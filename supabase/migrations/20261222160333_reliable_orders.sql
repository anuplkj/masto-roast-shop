-- Webstore only. Preserve existing accounts and prevent automatic first-user promotion.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(id,email) values(new.id,new.email);
  insert into public.user_roles(user_id,role) values(new.id,'user');
  return new;
end $$;

alter table public.orders add column user_id uuid references auth.users(id) on delete set null;
create index orders_by_customer on public.orders(user_id,created_at desc);
create index order_lines_by_order on public.order_items(order_id);
alter table public.settings add column bank_transfer_enabled boolean not null default true;
alter table public.products add column elevation_m integer, add column variety text, add column harvest_year integer, add column seo_description text;
create table public.testimonials (
 id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
 kind text not null check(kind in ('testimonial','logo')), author text not null, role text,
 quote text, logo_url text, sort_order integer not null default 0, active boolean not null default true
);
alter table public.testimonials enable row level security;
create policy published on public.testimonials for select using(active);
create policy manage on public.testimonials for all to authenticated using(public.has_role(auth.uid(),'admin')) with check(public.has_role(auth.uid(),'admin'));
grant select on public.testimonials to anon,authenticated;
grant insert,update,delete on public.testimonials to authenticated;

drop policy "Anyone can read order items" on public.order_items;
drop policy "Anyone can create order items" on public.order_items;
drop policy "Anyone can read order by id" on public.orders;
drop policy "Anyone can create orders" on public.orders;
revoke all on public.orders,public.order_items from anon,authenticated;
grant select on public.orders,public.order_items to authenticated;
grant update(status) on public.orders to authenticated;
create policy my_orders on public.orders for select to authenticated using (user_id=(select auth.uid()));
create policy my_lines on public.order_items for select to authenticated using (
 exists(select 1 from public.orders o where o.id=order_id and o.user_id=(select auth.uid())));
alter policy "Anyone can read products" on public.products using(active);
alter policy "Anyone can read variants" on public.product_variants using(exists(select 1 from public.products p where p.id=product_id and p.active));
alter policy "Anyone can submit inquiry" on public.wholesale_inquiries with check(status='new' and length(trim(name))>0 and length(trim(phone))>=7);
revoke insert on public.wholesale_inquiries from anon,authenticated;
grant insert(name,business,phone,monthly_demand,notes) on public.wholesale_inquiries to anon,authenticated;

-- Only public settings via the storefront API. Admin edits still use the original table.
alter policy "Anyone can read settings" on public.settings to authenticated using(public.has_role(auth.uid(),'admin'));
create function public.store_settings() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('brand_name',brand_name,'logo_url',logo_url,'whatsapp_number',whatsapp_number,
 'wholesale_whatsapp',wholesale_whatsapp,'shipping_flat_rate',shipping_flat_rate,'free_shipping_threshold',free_shipping_threshold,
 'contact_email',contact_email,'contact_phone',contact_phone,'bank_details',bank_details,'pickup_address',pickup_address,
 'instagram_url',instagram_url,'facebook_url',facebook_url,'bank_transfer_enabled',bank_transfer_enabled)
 from public.settings where id=1
$$;
drop policy "Anyone can read coupons" on public.coupons;
create function public.active_coupon(p_code text) returns jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(c) from public.coupons c where active and code=upper(trim(p_code))
$$;

create schema if not exists store_private;
revoke all on schema store_private from public,anon,authenticated;
create table store_private.requests(
 request_id uuid primary key, order_id uuid unique not null references public.orders on delete cascade,
 guest boolean not null, created_at timestamptz not null default now(), payload jsonb not null
);
create table public.order_notifications(
 order_id uuid primary key references public.orders on delete cascade,
 state text not null default 'pending' check(state in ('pending','sending','accepted','failed')),
 attempts integer not null default 0, updated_at timestamptz not null default now(), detail text
);
alter table public.order_notifications enable row level security;
revoke all on public.order_notifications from anon,authenticated;
grant select on public.order_notifications to authenticated;
grant all on public.order_notifications to service_role;
create policy admin_delivery on public.order_notifications for select to authenticated using(public.has_role(auth.uid(),'admin'));

create function public.order_receipt(p_id uuid,p_key uuid default null) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('order',to_jsonb(o)-'user_id','items',
   (select jsonb_agg(i order by i.product_name,i.weight) from public.order_items i where i.order_id=o.id))
 from public.orders o where o.id=p_id and (o.user_id=auth.uid() or public.has_role(auth.uid(),'admin')
 or exists(select 1 from store_private.requests r where r.order_id=o.id and r.guest
 and r.request_id=p_key and r.created_at>now()-interval '24 hours'))
$$;

create function public.place_order(p_key uuid,p_order jsonb) returns uuid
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
 if (select count(distinct (a.product_id,a.weight)) from jsonb_to_recordset(p_order->'items') a(product_id uuid,weight text))<>n then raise exception 'Duplicate bag selection'; end if;
 for line in select * from jsonb_to_recordset(p_order->'items') a(product_id uuid,weight text,qty int,unit_price int) order by product_id,weight loop
   select v.*,p.name into variant from public.product_variants v join public.products p on p.id=v.product_id
    where p.active and v.product_id=line.product_id and v.weight::text=line.weight for update of v for share of p;
   if not found or variant.price_npr<=0 or variant.price_npr is distinct from line.unit_price then raise exception 'Bag unavailable or price changed. Refresh your cart.'; end if;
   if line.qty is null or line.qty<1 or line.qty>variant.stock then raise exception 'Insufficient stock. Refresh your cart.'; end if;
   update public.product_variants set stock=stock-line.qty where id=variant.id;
   subtotal_n:=subtotal_n+variant.price_npr*line.qty;
   lines:=lines||jsonb_build_object('product_id',variant.product_id,'product_name',variant.name,'weight',variant.weight,'qty',line.qty,'unit_price',variant.price_npr);
 end loop;
 if code is not null then
   select * into c from public.coupons where coupons.code=checkout.code and active for share;
   if not found or c.value<0 or (c.type='percent' and c.value>100) then raise exception 'Coupon unavailable'; end if;
   discount_n:=case when c.type='percent' then round(subtotal_n*c.value::numeric/100) else least(subtotal_n,c.value) end;
 end if;
 fee:=case when d='pickup' or subtotal_n-discount_n>=s.free_shipping_threshold then 0 else s.shipping_flat_rate end;
 if fee<0 or (p_order->>'total')::int is distinct from subtotal_n-discount_n+fee then raise exception 'Total changed. Refresh your cart.'; end if;
 insert into public.orders(user_id,customer_name,customer_phone,customer_address,delivery,payment,notes,subtotal,shipping,discount,coupon_code,total)
 values(uid,trim(p_order->>'name'),trim(p_order->>'phone'),coalesce(trim(p_order->>'address'),''),d,pay,nullif(p_order->>'notes',''),subtotal_n,fee,discount_n,code,subtotal_n-discount_n+fee) returning id into oid;
 insert into public.order_items(order_id,product_id,product_name,weight,qty,unit_price)
 select oid,x.product_id,x.product_name,x.weight,x.qty,x.unit_price from jsonb_to_recordset(lines)
 x(product_id uuid,product_name text,weight public.weight_option,qty int,unit_price int);
 insert into store_private.requests values(p_key,oid,uid is null,now(),to_jsonb(sha256(convert_to(p_order::text,'UTF8'))));
 insert into public.order_notifications(order_id) values(oid);
 return oid;
end $$;

create function store_private.release_bags() returns trigger language plpgsql security definer set search_path='' as $$
declare item record;
begin
 if old.status=new.status then return new; end if;
 if old.status in ('cancelled','fulfilled') then raise exception 'Completed orders cannot be reopened without stock reconciliation'; end if;
 if new.status='cancelled' and exists(select 1 from store_private.requests where order_id=new.id) then
  for item in select * from public.order_items where order_id=new.id order by product_id,weight::text loop
   update public.product_variants set stock=stock+item.qty where product_id=item.product_id and weight=item.weight;
   if not found then raise exception 'Restore the missing variant before cancelling'; end if;
  end loop;
 end if;
 return new;
end $$;
create trigger release_bags before update of status on public.orders for each row execute function store_private.release_bags();

revoke execute on function public.store_settings(),public.active_coupon(text),public.order_receipt(uuid,uuid),public.place_order(uuid,jsonb) from public;
grant execute on function public.store_settings(),public.active_coupon(text),public.order_receipt(uuid,uuid),public.place_order(uuid,jsonb) to anon,authenticated;
alter publication supabase_realtime add table public.orders,public.order_items,public.order_notifications;
notify pgrst,'reload schema';
