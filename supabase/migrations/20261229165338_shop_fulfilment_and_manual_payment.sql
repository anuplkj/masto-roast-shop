alter table public.orders
 add column payment_state text not null default 'unverified' check(payment_state in ('unverified','unpaid','pending_verification','paid','refunded')),
 add column packing_stage text check(packing_stage in ('packing','ready_for_pickup','dispatched')),
 add column delivery_zone text check(delivery_zone in ('valley','outside','nationwide','pickup'));
alter table public.orders alter column payment_state set default 'unpaid';
alter table public.settings add column outside_rate integer check(outside_rate between 0 and 100000),
 add column merchant_qr text check(merchant_qr is null or merchant_qr ~ '^https://jrvletkjhlivuyfqayku[.]supabase[.]co/storage/v1/object/public/branding/[a-zA-Z0-9_/-]+[.](png|webp|jpg)$');

create function store_private.check_order_progress() returns trigger language plpgsql set search_path='' as $$
begin
 if new.status <> old.status then
   new.packing_stage := null;
 elsif new.packing_stage is distinct from old.packing_stage then
   if old.status <> 'confirmed' or new.packing_stage is null or
     (old.packing_stage is null and new.packing_stage <> 'packing') or
     (old.packing_stage = 'packing' and new.packing_stage <> (case when old.delivery='pickup' then 'ready_for_pickup' else 'dispatched' end)) or
     old.packing_stage in ('ready_for_pickup','dispatched')
   then raise exception 'Check the order stage and delivery method'; end if;
 end if;
 if new.payment_state is distinct from old.payment_state then
   if new.payment_state='unverified' or old.payment_state='refunded' or
      (old.payment_state='paid' and new.payment_state<>'refunded') or
      (old.payment_state<>'paid' and new.payment_state='refunded') or
      (old.status='cancelled' and old.payment_state<>'unverified' and new.payment_state not in ('refunded','unpaid'))
   then raise exception 'Check payment history before changing payment state'; end if;
 end if;
 return new;
end $$;
revoke all on function store_private.check_order_progress() from public,anon,authenticated;
create trigger check_order_progress before update of status,packing_stage,payment_state on public.orders
 for each row execute function store_private.check_order_progress();
grant update(packing_stage,payment_state) on public.orders to authenticated;
CREATE OR REPLACE FUNCTION public.place_order(p_key uuid, p_order jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
<<checkout>>
declare
 zone text; uid uuid:=auth.uid(); oid uuid; prev store_private.requests%rowtype;
 s public.settings%rowtype; c public.coupons%rowtype;
 d public.delivery_method:=p_order->>'delivery'; pay public.payment_method:=p_order->>'payment';
 code text:=nullif(upper(trim(p_order->>'coupon')),'');
 line record; variant record; subtotal_n integer:=0; discount_n integer:=0; fee integer; n integer;
 lines jsonb:='[]'; existing_owner uuid;
begin
 if p_key is null or jsonb_typeof(p_order->'items') is distinct from 'array' or octet_length(p_order::text)>40000 then raise exception 'Invalid cart'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_key::text,0));
 select * into prev from store_private.requests where request_id=p_key;
 if found then
   select user_id into existing_owner from public.orders where id=prev.order_id;
   if prev.payload<>(to_jsonb(sha256(convert_to(p_order::text,'UTF8')))) or uid is distinct from existing_owner or prev.guest<>(uid is null) then raise exception 'Checkout changed. Review the previous order before retrying.'; end if;
   return prev.order_id;
 end if;
 n:=jsonb_array_length(p_order->'items');
 if n not between 1 and 100 or d is null or pay is null
 or coalesce(length(trim(p_order->>'name')),0) not between 2 and 80
 or coalesce(length(trim(p_order->>'phone')),0) not between 7 and 20
 or length(regexp_replace(p_order->>'phone','[^0-9]','','g'))<7
 or coalesce(length(trim(p_order->>'address')),0) not between (case when d='pickup' then 0 else 5 end) and 300
 or length(p_order->>'notes')>500 or length(code)>40 then raise exception 'Check customer, delivery and cart details'; end if;
 select * into strict s from public.settings where id=1 for share;
 if pay='bank' and not s.bank_transfer_enabled then raise exception 'Bank transfer unavailable'; end if;
 if (select count(distinct (a.product_id,a.weight,coalesce(a.grind,'Whole beans'))) from jsonb_to_recordset(p_order->'items') a(product_id uuid,grind text,weight text))<>n then raise exception 'Duplicate bag selection'; end if;
 for line in select * from jsonb_to_recordset(p_order->'items') a(product_id uuid,grind text,weight text,qty int,unit_price int) order by product_id,weight loop
   if line.grind is not null and line.grind not in ('Whole beans','Espresso','Moka pot','Pour-over','French press') then raise exception 'Choose a valid grind'; end if;
   select v.*,p.name into variant from public.product_variants v join public.products p on p.id=v.product_id
    where p.active and v.product_id=line.product_id and v.weight::text=line.weight for update of v for share of p;
   if not found or variant.price_npr<=0 or variant.price_npr is distinct from line.unit_price then raise exception 'Bag unavailable or price changed. Refresh your cart.'; end if;
   if line.qty is null or line.qty<1 or line.qty>variant.stock then raise exception 'Insufficient stock. Refresh your cart.'; end if;
   update public.product_variants set stock=stock-line.qty where id=variant.id;
   subtotal_n:=subtotal_n+variant.price_npr*line.qty;
   lines:=lines||jsonb_build_object('product_id',variant.product_id,'product_name',variant.name,'weight',variant.weight,'grind',coalesce(line.grind,'Whole beans'),'qty',line.qty,'unit_price',variant.price_npr);
 end loop;
 if code is not null then
   select * into c from public.coupons where coupons.code=checkout.code and active for update;
   if not found or c.expires_on < (now() at time zone 'Asia/Kathmandu')::date or c.redemptions>=c.max_uses or subtotal_n<c.minimum_npr or c.value<0 or (c.type='percent' and c.value>100) then raise exception 'Coupon unavailable'; end if;
   update public.coupons set redemptions=redemptions+1 where coupons.code=c.code;
   discount_n:=case when c.type='percent' then round(subtotal_n*c.value::numeric/100) else least(subtotal_n,c.value) end;
 end if;
 zone:=case when d='pickup' then 'pickup' when s.outside_rate is null then 'nationwide' else p_order->>'zone' end;
 if d='delivery' and s.outside_rate is not null and (zone is null or zone not in ('valley','outside')) then raise exception 'Choose the delivery area'; end if;
 fee:=case when d='pickup' or subtotal_n-discount_n>=s.free_shipping_threshold then 0 when zone='outside' then s.outside_rate else s.shipping_flat_rate end;
 if fee<0 or (p_order->>'total')::int is distinct from subtotal_n-discount_n+fee then raise exception 'Total changed. Refresh your cart.'; end if;
 insert into public.orders(user_id,customer_name,customer_phone,customer_address,delivery,payment,notes,subtotal,shipping,discount,coupon_code,total,delivery_zone)
 values(uid,trim(p_order->>'name'),trim(p_order->>'phone'),coalesce(trim(p_order->>'address'),''),d,pay,nullif(p_order->>'notes',''),subtotal_n,fee,discount_n,code,subtotal_n-discount_n+fee,zone) returning id into oid;
 insert into public.order_items(order_id,product_id,product_name,weight,grind,qty,unit_price)
 select oid,x.product_id,x.product_name,x.weight,x.grind,x.qty,x.unit_price from jsonb_to_recordset(lines)
 x(product_id uuid,product_name text,weight public.weight_option,grind text,qty int,unit_price int);
 insert into store_private.requests values(p_key,oid,uid is null,now(),to_jsonb(sha256(convert_to(p_order::text,'UTF8'))));
 insert into public.order_notifications(order_id) values(oid);
 return oid;
end $function$
;
CREATE OR REPLACE FUNCTION public.store_settings()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('headline',headline,'hero_image',hero_image,'supporting_text',supporting_text,'shop_label',shop_label,'business_label',business_label,'brand_name',brand_name,'logo_url',logo_url,'whatsapp_number',whatsapp_number,
 'wholesale_whatsapp',wholesale_whatsapp,'shipping_flat_rate',shipping_flat_rate,'free_shipping_threshold',free_shipping_threshold,
 'contact_email',contact_email,'contact_phone',contact_phone,'outside_rate',outside_rate,'merchant_qr',case when bank_transfer_enabled then merchant_qr end,'bank_details',case when bank_transfer_enabled then bank_details else '' end,'pickup_address',pickup_address,
 'instagram_url',instagram_url,'facebook_url',facebook_url,'bank_transfer_enabled',bank_transfer_enabled)
 from public.settings where id=1
$function$
;
CREATE OR REPLACE FUNCTION public.admin_queue(search_term text, status_filter text, day_filter text, page_number integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
 if not coalesce(public.has_role(auth.uid(),'admin'),false) then raise exception 'Admin required'; end if;
 with hits as (
  select o.* from public.orders o where (status_filter='' or coalesce(o.packing_stage,o.status::text)=status_filter or 'payment:'||o.payment_state=status_filter)
  and (day_filter='' or (o.created_at at time zone 'Asia/Kathmandu')::date=nullif(day_filter,'')::date)
  and (search_term='' or strpos(lower(o.id::text||' '||o.customer_name||' '||o.customer_phone),lower(trim(search_term)))>0)
 ), page as (
  select h.*, (select jsonb_agg(i order by i.product_name,i.weight,i.grind) from public.order_items i where i.order_id=h.id) as items,
   (select to_jsonb(n) from public.order_notifications n where n.order_id=h.id) as notification
  from hits h order by created_at desc,id limit 15 offset (greatest(0,page_number)*15)
 )
 select jsonb_build_object('rows',coalesce((select jsonb_agg(p order by p.created_at desc,p.id) from page p),'[]'::jsonb),
 'total',(select count(*) from hits),'fresh',(select count(*) from public.orders where status='new')) into result;
 return result;
end $function$
;
