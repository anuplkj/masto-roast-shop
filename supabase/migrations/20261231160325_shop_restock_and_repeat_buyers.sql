-- One watch per member and bag. No extra copy of contact details.
create table store_private.stock_watches (
 member uuid not null references auth.users(id) on delete cascade,
 bag uuid not null references public.product_variants(id) on delete cascade,
 requested_at timestamptz not null default now(),
 primary key(member,bag)
);
create index stock_watch_bags on store_private.stock_watches(bag);
alter table store_private.stock_watches enable row level security;
revoke all on store_private.stock_watches from public,anon,authenticated;

create function public.watch_bag(bag_id uuid, watching boolean)
returns void language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid();
begin
 if who is null or watching is null then raise exception 'Sign in to update the waiting list'; end if;
 if not watching then
   delete from store_private.stock_watches where member=who and bag=bag_id;
   return;
 end if;
 perform 1 from public.product_variants v join public.products p on p.id=v.product_id
 where v.id=bag_id and p.active and not p.archived and v.stock=0 and v.price_npr>0 for share of v,p;
 if not found then raise exception 'Availability changed. Please refresh this coffee.'; end if;
 insert into store_private.stock_watches(member,bag) values(who,bag_id) on conflict do nothing;
end $$;

create function public.my_watches() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',w.bag,'weight',v.weight,
 'coffee',case when p.active and not p.archived then p.name else 'Unavailable coffee' end,
 'slug',case when p.active and not p.archived then p.slug end,
 'ready',p.active and not p.archived and v.stock>0 and v.price_npr>0)
 order by w.requested_at desc),'[]'::jsonb)
 from store_private.stock_watches w join public.product_variants v on w.bag=v.id join public.products p on p.id=v.product_id
 where w.member=auth.uid()
$$;

create function public.shop_customers(page_no integer default 0,segment text default 'all',term text default '')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r jsonb;
begin
 if not coalesce(public.has_role(auth.uid(),'admin'),false) then raise exception 'Admin required'; end if;
 if page_no is null or page_no not between 0 and 100000 or segment not in ('all','once','repeat','inactive') or length(term)>100 then raise exception 'Invalid filter'; end if;
 with purchases as (
  select id,created_at,customer_name,customer_phone,user_id,total,
    coalesce('account-'||user_id::text,'guest-'||nullif(regexp_replace(customer_phone,'[^0-9]','','g'),''),'order-'||id::text) as buyer
  from public.orders where status='fulfilled' and payment_state='paid' and not exclude_reports
 ), grouped as (
  select buyer,count(*) as purchases,sum(total) spent,round(avg(total)) average,
   min(created_at) as first_at,max(created_at) as latest,
   round(extract(epoch from max(created_at)-min(created_at))/86400/nullif(count(*)-1,0),1) gap_days,
   max(created_at)<now()-interval '60 days' as inactive,
   (array_agg(customer_name order by created_at desc,id))[1] as customer,
   (array_agg(customer_phone order by created_at desc,id))[1] as phone,
   bool_and(user_id is null) as guest
  from purchases group by buyer
 ), matches as (
  select * from grouped where (segment='all' or (segment='once' and purchases=1) or (segment='repeat' and purchases>1) or (segment='inactive' and inactive))
   and strpos(lower(customer||' '||phone),lower(trim(coalesce(term,''))))>0
 ), page as (
  select * from matches order by latest desc,buyer limit 20 offset page_no*20
 ), details as (
  select p.*, (
   select i.product_name from purchases o join public.order_items i on i.order_id=o.id where o.buyer=p.buyer
   group by i.product_name order by sum(i.qty) desc,i.product_name limit 1
  ) as coffee,(
   select i.grind from purchases o join public.order_items i on i.order_id=o.id where o.buyer=p.buyer
   group by i.grind order by sum(i.qty) desc,i.grind limit 1
  ) as grind from page p
 )
 select jsonb_build_object('total',(select count(*) from grouped),
 'repeat',(select count(*) from grouped where purchases>1),
 'inactive',(select count(*) from grouped where inactive),
 'matches',(select count(*) from matches),
 'average',(select round(avg(total)) from purchases),
 'customers',coalesce((select jsonb_agg(to_jsonb(d)-'buyer' order by d.latest desc,d.buyer) from details d),'[]'::jsonb),
 'watches',coalesce((select jsonb_agg(t order by t.interested desc,t.coffee,t.weight) from (
 select p.name coffee,v.weight,v.stock,count(*) interested,p.active and not p.archived and v.price_npr>0 and v.stock>0 as ready
 from store_private.stock_watches w join public.product_variants v on v.id=w.bag join public.products p on p.id=v.product_id group by p.id,v.id
 ) t),'[]'::jsonb)) into r;
 return r;
end $$;
revoke all on function public.shop_customers(integer,text,text),public.watch_bag(uuid,boolean),public.my_watches() from public,anon;
grant execute on function public.shop_customers(integer,text,text),public.watch_bag(uuid,boolean),public.my_watches() to authenticated;
