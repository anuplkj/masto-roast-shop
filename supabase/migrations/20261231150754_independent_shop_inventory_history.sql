-- Inventory belongs to the shop only. Initialize under the same lock as trigger creation.
alter table public.product_variants add column low_stock_at integer not null default 5 check(low_stock_at>=0);
create table store_private.stock_log (
 id bigint generated always as identity primary key,
 happened_at timestamptz not null default clock_timestamp(),
 variant uuid not null, coffee text not null, weight text not null,
 before_qty integer not null, after_qty integer not null,
 kind text not null, note text, order_id uuid, actor uuid
);
alter table store_private.stock_log enable row level security;
revoke all on store_private.stock_log from public,anon,authenticated;
create index stock_variant_history on store_private.stock_log(variant,id desc);
insert into store_private.stock_log(variant,coffee,weight,before_qty,after_qty,kind)
select v.id,p.name,v.weight,0,v.stock,'opening' from public.product_variants v join public.products p on p.id=v.product_id;

create function store_private.record_stock() returns trigger language plpgsql security definer set search_path='' as $$
declare
 v public.product_variants%rowtype;
 action_name text:=nullif(current_setting('shop.action',true),'');
 reason text:=nullif(trim(current_setting('shop.reason',true)),'');
 ref uuid:=nullif(current_setting('shop.order_ref',true),'')::uuid;
begin
 if tg_op='DELETE' then v:=old; action_name:='removed';
 elsif tg_op='INSERT' then v:=new; action_name:='opening';
 else
   v:=new;
   if new.stock=old.stock and new.low_stock_at=old.low_stock_at and action_name is distinct from 'count' then return new; end if;
   if new.low_stock_at<>old.low_stock_at and old.stock=new.stock then
     action_name:='threshold'; reason:=old.low_stock_at::text||' → '||new.low_stock_at::text||' bags';
   end if;
   if action_name is null or (action_name in ('correction','count') and reason is null) then
     raise exception 'Use Inventory or add a reason for the stock change';
   end if;
 end if;
 insert into store_private.stock_log(variant,coffee,weight,before_qty,after_qty,kind,note,order_id,actor)
 values(v.id,coalesce((select name from public.products where id=v.product_id),
 (select coffee from store_private.stock_log where variant=v.id order by id desc limit 1),'Deleted coffee'),
 v.weight,coalesce(old.stock,0),coalesce(new.stock,0),action_name,left(reason,240),ref,auth.uid());
 return null;
end $$;
revoke all on function store_private.record_stock() from public,anon,authenticated;
create trigger shop_stock_log after insert or delete or update of stock,low_stock_at on public.product_variants
 for each row execute function store_private.record_stock();

create function public.shop_stock_change(bag uuid,expected integer,expected_limit integer,operation text,amount integer,reason text)
returns void language plpgsql security definer set search_path='' as $$
declare v public.product_variants%rowtype; target integer;
begin
 if not coalesce(public.has_role(auth.uid(),'admin'),false) then raise exception 'Admin required'; end if;
 select * into strict v from public.product_variants where id=bag for update;
 if v.stock is distinct from expected or v.low_stock_at is distinct from expected_limit then
  raise exception 'Stock or threshold changed. Refresh and review before saving.';
 end if;
 if operation is null or operation not in ('roast','offline','sample','damage','waste','correction','count','threshold')
   or amount is null or amount<0 or (amount=0 and operation not in ('count','threshold','correction')) then raise exception 'Enter a valid bag count'; end if;
 if length(coalesce(reason,''))>240 or (operation in ('correction','count') and coalesce(trim(reason),'')='') then raise exception 'Add a reason of up to 240 characters'; end if;
 target:=case when operation='roast' then v.stock+amount
              when operation in ('count','correction') then amount
              when operation='threshold' then v.stock else v.stock-amount end;
 if target<0 then raise exception 'Not enough available bags'; end if;
 if target=v.stock and operation='correction' then raise exception 'Use physical count to confirm an unchanged quantity'; end if;
 perform set_config('shop.action',operation,true);
 perform set_config('shop.reason',coalesce(reason,''),true);
 update public.product_variants set stock=target,low_stock_at=case when operation='threshold' then amount else v.low_stock_at end where id=bag;
 perform set_config('shop.action','',true);
 perform set_config('shop.reason','',true);
end $$;
create function public.shop_inventory(bag uuid default null, older_than bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.has_role(auth.uid(),'admin'),false) then raise exception 'Admin required'; end if;
 return jsonb_build_object('bags',(select coalesce(jsonb_agg(b order by b.coffee,b.grams),'[]'::jsonb) from (
 select v.id,p.name coffee,p.active,p.archived,v.weight,case v.weight::text when '250g' then 250 when '500g' then 500 else 1000 end grams,
 v.price_npr price,v.stock,v.low_stock_at threshold,
 (select after_qty from store_private.stock_log where variant=v.id order by id desc limit 1) ledger,
 (select happened_at from store_private.stock_log where variant=v.id and kind='count' order by id desc limit 1) last_count
 from public.product_variants v join public.products p on p.id=v.product_id) b),
 'history',(select coalesce(jsonb_agg(m order by m.id desc),'[]'::jsonb) from (
 select * from store_private.stock_log where (bag is null or variant=bag) and (older_than is null or id<older_than)
 order by id desc limit 26) m));
end $$;
revoke all on function public.shop_stock_change(uuid,integer,integer,text,integer,text),public.shop_inventory(uuid,bigint) from public,anon;
grant execute on function public.shop_stock_change(uuid,integer,integer,text,integer,text),public.shop_inventory(uuid,bigint) to authenticated;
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
 oid:=gen_random_uuid();
 perform set_config('shop.action','checkout',true);
 perform set_config('shop.order_ref',oid::text,true);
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
 perform set_config('shop.action','',true);
 perform set_config('shop.order_ref','',true);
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
 insert into public.orders(id,user_id,customer_name,customer_phone,customer_address,delivery,payment,notes,subtotal,shipping,discount,coupon_code,total,delivery_zone)
 values(oid,uid,trim(p_order->>'name'),trim(p_order->>'phone'),coalesce(trim(p_order->>'address'),''),d,pay,nullif(p_order->>'notes',''),subtotal_n,fee,discount_n,code,subtotal_n-discount_n+fee,zone) returning id into oid;
 insert into public.order_items(order_id,product_id,product_name,weight,grind,qty,unit_price)
 select oid,x.product_id,x.product_name,x.weight,x.grind,x.qty,x.unit_price from jsonb_to_recordset(lines)
 x(product_id uuid,product_name text,weight public.weight_option,grind text,qty int,unit_price int);
 insert into store_private.requests values(p_key,oid,uid is null,now(),to_jsonb(sha256(convert_to(p_order::text,'UTF8'))));
 insert into public.order_notifications(order_id) values(oid);
 return oid;
end $function$
;
CREATE OR REPLACE FUNCTION store_private.release_bags()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare item record;
begin
 if old.status=new.status then return new; end if;
 if old.status in ('cancelled','fulfilled') then raise exception 'Completed orders cannot be reopened without stock reconciliation'; end if;
 if new.status='cancelled' and exists(select 1 from store_private.requests where order_id=new.id) then
  perform set_config('shop.action','cancelled',true);
  perform set_config('shop.order_ref',new.id::text,true);
  for item in select * from public.order_items where order_id=new.id order by product_id,weight::text loop
   update public.product_variants set stock=stock+item.qty where product_id=item.product_id and weight=item.weight;
   if not found then raise exception 'Restore the missing variant before cancelling'; end if;
  end loop;
  perform set_config('shop.action','',true);
  perform set_config('shop.order_ref','',true);
 end if;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.save_catalogue(p_product jsonb, p_before jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare p public.products%rowtype; v record; original public.products%rowtype; oldbag public.product_variants%rowtype; expected jsonb;
begin
 if not coalesce(public.has_role(auth.uid(),'admin'),false) then raise exception 'Admin required'; end if;
 p:=jsonb_populate_record(null::public.products,p_product);
 if coalesce(trim(p.name),'')='' or coalesce(p.slug,'') !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'Enter a name and a lowercase hyphenated slug'; end if;
 if p.id is null then
  insert into public.products(name,slug,short_note,active,featured) values(trim(p.name),p.slug,p.short_note,false,false) returning id into p.id;
  insert into public.product_variants(product_id,weight,price_npr,stock) select p.id,w,0,0 from unnest(enum_range(null::public.weight_option)) w;
  return p.id;
 end if;
 select * into strict original from public.products where id=p.id for update;
 if original.updated_at is distinct from (p_before->>'updated_at')::timestamptz then raise exception 'Coffee changed. Reload before saving.'; end if;
 if p.active and (p.archived or coalesce(trim(p.origin),'')='' or coalesce(trim(p.roast),'')='' or coalesce(trim(p.dispatch_note),'')='' or coalesce(array_length(p.flavor_notes,1),0)=0 or coalesce(array_length(p.brew_recommendations,1),0)=0) then raise exception 'Add origin, roast, tasting notes, brew method and dispatch estimate before publishing.'; end if;
 if jsonb_array_length(p_product->'variants') is distinct from 3 or (select count(distinct bag->>'weight') from jsonb_array_elements(p_product->'variants') bag)<>3 then raise exception 'Three distinct bag sizes are required'; end if;
 perform set_config('shop.action','correction',true);
 perform set_config('shop.reason',coalesce(p_product->>'stock_reason',''),true);
 for v in select * from jsonb_to_recordset(p_product->'variants') t(id uuid,weight public.weight_option,price_npr integer, stock integer) order by weight::text loop
  if v.stock<0 or v.price_npr<0 or (p.active and v.price_npr<=0) then raise exception 'Enter a positive price per bag and non-negative stock'; end if;
  select * into strict oldbag from public.product_variants where id=v.id and product_id=p.id and weight=v.weight for update;
  select x into expected from jsonb_array_elements(p_before->'variants') x where x->>'id'=v.id::text;
  if oldbag.stock is distinct from (expected->>'stock')::int or oldbag.price_npr is distinct from (expected->>'price_npr')::int then raise exception 'Stock or price changed. Refresh before saving.'; end if;
  update public.product_variants set price_npr=v.price_npr,stock=v.stock where id=v.id;
 end loop;
 perform set_config('shop.action','',true);
 perform set_config('shop.reason','',true);
 update public.products set name=trim(p.name),slug=p.slug,short_note=p.short_note,description=p.description,flavor_notes=p.flavor_notes,brew_recommendations=p.brew_recommendations,roast=p.roast,process=p.process,origin=p.origin,active=p.active,featured=p.featured,image_url=p.image_url,elevation_m=p.elevation_m,variety=p.variety,harvest_year=p.harvest_year,seo_description=p.seo_description,archived=p.archived,dispatch_note=p.dispatch_note,updated_at=now() where id=p.id;
 return p.id;
end $function$
;
