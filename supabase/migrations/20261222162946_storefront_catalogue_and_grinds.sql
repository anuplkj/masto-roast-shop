alter table public.products add column archived boolean not null default false, add column dispatch_note text;
alter table public.products alter column active set default false;
alter table public.products add constraint no_live_archive check(not (archived and active));
alter table public.product_variants add constraint bag_amounts check(stock>=0 and price_npr>=0);
alter table public.gallery_images add column alt_text text;
alter table public.wholesale_inquiries add column owner_name text, add column follow_up date, add column sample_status text default 'Not requested', add column outcome text;
alter table public.settings add column hero_image text, add column headline text, add column supporting_text text, add column shop_label text, add column business_label text;
alter table public.coupons add column expires_on date, add column minimum_npr int not null default 0 check(minimum_npr>=0), add column max_uses int check(max_uses>0), add column redemptions int not null default 0;
alter table public.coupons add constraint valid_discount check(value>0 and (type<>'percent' or value<=100) and code=upper(trim(code)) and length(code) between 1 and 40);
create table public.settings_history(
 id bigint generated always as identity primary key, changed_at timestamptz default now(), actor uuid default auth.uid(), fields text[] not null
);
alter table public.settings_history enable row level security;
revoke all on public.settings_history from public,anon,authenticated;
grant select on public.settings_history to authenticated;
create policy admin_history on public.settings_history for select to authenticated using(public.has_role(auth.uid(),'admin'));
update public.settings set pickup_address='Hattiban, Lalitpur' where id=1 and nullif(trim(pickup_address),'') is null;
create function store_private.audit_store() returns trigger language plpgsql security definer set search_path='' as $$
declare changed text[];
begin
 select array_agg(key order by key) into changed from jsonb_each(to_jsonb(new)) where key<>'updated_at' and value is distinct from (to_jsonb(old)->key);
 if changed is not null then insert into public.settings_history(fields) values(changed); end if;
 return new;
end $$;
create trigger store_history after update on public.settings for each row execute function store_private.audit_store();

create function public.save_catalogue(p_product jsonb,p_before jsonb default null) returns uuid
language plpgsql security invoker set search_path='' as $$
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
 for v in select * from jsonb_to_recordset(p_product->'variants') t(id uuid,weight public.weight_option,price_npr integer, stock integer) order by weight::text loop
  if v.stock<0 or v.price_npr<0 or (p.active and v.price_npr<=0) then raise exception 'Enter a positive price per bag and non-negative stock'; end if;
  select * into strict oldbag from public.product_variants where id=v.id and product_id=p.id and weight=v.weight for update;
  select x into expected from jsonb_array_elements(p_before->'variants') x where x->>'id'=v.id::text;
  if oldbag.stock is distinct from (expected->>'stock')::int or oldbag.price_npr is distinct from (expected->>'price_npr')::int then raise exception 'Stock or price changed. Refresh before saving.'; end if;
  update public.product_variants set price_npr=v.price_npr,stock=v.stock where id=v.id;
 end loop;
 update public.products set name=trim(p.name),slug=p.slug,short_note=p.short_note,description=p.description,flavor_notes=p.flavor_notes,brew_recommendations=p.brew_recommendations,roast=p.roast,process=p.process,origin=p.origin,active=p.active,featured=p.featured,image_url=p.image_url,elevation_m=p.elevation_m,variety=p.variety,harvest_year=p.harvest_year,seo_description=p.seo_description,archived=p.archived,dispatch_note=p.dispatch_note,updated_at=now() where id=p.id;
 return p.id;
end $$;
revoke all on function public.save_catalogue(jsonb,jsonb) from public,anon;
grant execute on function public.save_catalogue(jsonb,jsonb) to authenticated;

create function store_private.guard_history() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.order_items where product_id=old.id) then raise exception 'This coffee has order history. Archive it instead.'; end if;
 return old;
end $$;
create trigger preserve_sold_coffee before delete on public.products for each row execute function store_private.guard_history();
with added as (
 insert into public.products(name,slug,origin,process,active,featured,sort_order) values
 ('Ilam Washed','ilam-washed','Ilam, Nepal','Washed',false,false,101),
 ('Ilam Natural','ilam-natural','Ilam, Nepal','Natural',false,false,102),
 ('House Blend','house-blend','Nepal 60% / India 40%',null,false,false,103),
 ('Indian Arabica','indian-arabica','India',null,false,false,104)
 on conflict(slug) do nothing returning id
)
insert into public.product_variants(product_id,weight,stock,price_npr) select id,w,0,0 from added cross join unnest(enum_range(null::public.weight_option)) w;
alter table public.order_items add column grind text not null default 'Not recorded' check(grind='Not recorded' or grind in ('Whole beans','Espresso','Moka pot','Pour-over','French press'));
alter table public.order_items alter column grind set default 'Whole beans';
create or replace function public.store_settings() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('headline',headline,'hero_image',hero_image,'supporting_text',supporting_text,'shop_label',shop_label,'business_label',business_label,'brand_name',brand_name,'logo_url',logo_url,'whatsapp_number',whatsapp_number,
 'wholesale_whatsapp',wholesale_whatsapp,'shipping_flat_rate',shipping_flat_rate,'free_shipping_threshold',free_shipping_threshold,
 'contact_email',contact_email,'contact_phone',contact_phone,'bank_details',bank_details,'pickup_address',pickup_address,
 'instagram_url',instagram_url,'facebook_url',facebook_url,'bank_transfer_enabled',bank_transfer_enabled)
 from public.settings where id=1
$$;
create or replace function public.active_coupon(p_code text) returns jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(c) from public.coupons c where active and (expires_on is null or expires_on >= (now() at time zone 'Asia/Kathmandu')::date) and (max_uses is null or redemptions<max_uses) and code=upper(trim(p_code))
$$;
create or replace function public.place_order(p_key uuid,p_order jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
<<checkout>>
declare
 uid uuid:=auth.uid(); oid uuid; prev store_private.requests%rowtype;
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
 fee:=case when d='pickup' or subtotal_n-discount_n>=s.free_shipping_threshold then 0 else s.shipping_flat_rate end;
 if fee<0 or (p_order->>'total')::int is distinct from subtotal_n-discount_n+fee then raise exception 'Total changed. Refresh your cart.'; end if;
 insert into public.orders(user_id,customer_name,customer_phone,customer_address,delivery,payment,notes,subtotal,shipping,discount,coupon_code,total)
 values(uid,trim(p_order->>'name'),trim(p_order->>'phone'),coalesce(trim(p_order->>'address'),''),d,pay,nullif(p_order->>'notes',''),subtotal_n,fee,discount_n,code,subtotal_n-discount_n+fee) returning id into oid;
 insert into public.order_items(order_id,product_id,product_name,weight,grind,qty,unit_price)
 select oid,x.product_id,x.product_name,x.weight,x.grind,x.qty,x.unit_price from jsonb_to_recordset(lines)
 x(product_id uuid,product_name text,weight public.weight_option,grind text,qty int,unit_price int);
 insert into store_private.requests values(p_key,oid,uid is null,now(),to_jsonb(sha256(convert_to(p_order::text,'UTF8'))));
 insert into public.order_notifications(order_id) values(oid);
 return oid;
end $$;
notify pgrst,'reload schema';create function public.admin_queue(search_term text,status_filter text,day_filter text,page_number int) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 if not coalesce(public.has_role(auth.uid(),'admin'),false) then raise exception 'Admin required'; end if;
 with hits as (
  select o.* from public.orders o where (status_filter='' or o.status::text=status_filter)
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
end $$;
revoke execute on function public.admin_queue(text,text,text,int) from public,anon;
grant execute on function public.admin_queue(text,text,text,int) to authenticated;
notify pgrst,'reload schema';
