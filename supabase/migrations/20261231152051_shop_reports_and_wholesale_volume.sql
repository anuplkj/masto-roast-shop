-- Kathmandu-day counts only. No customer, session, device or IP identifiers.
create table store_private.shop_activity(
 day date primary key, first_start timestamptz, views bigint not null default 0, adds bigint not null default 0, starts bigint not null default 0
);
alter table store_private.shop_activity enable row level security;
revoke all on store_private.shop_activity from public,anon,authenticated;
create function public.shop_event(event_name text) returns void language plpgsql security definer set search_path='' as $$
begin
 if event_name is null or event_name not in ('view','add','checkout') then raise exception 'Unknown event'; end if;
 if coalesce(public.has_role(auth.uid(),'admin'),false) then return; end if;
 insert into store_private.shop_activity as a(day,first_start,views,adds,starts)
 values((now() at time zone 'Asia/Kathmandu')::date,case when event_name='checkout' then now() end,(event_name='view')::int,(event_name='add')::int,(event_name='checkout')::int)
 on conflict(day) do update set first_start=coalesce(a.first_start,excluded.first_start),views=a.views+excluded.views, adds=a.adds+excluded.adds, starts=a.starts+excluded.starts;
end $$;
revoke all on function public.shop_event(text) from public;
grant execute on function public.shop_event(text) to anon,authenticated;

alter table public.wholesale_inquiries add column recurring_kg numeric(9,2) check(recurring_kg>=0);
alter table public.orders add column exclude_reports boolean not null default false;
grant update(exclude_reports) on public.orders to authenticated;

create function public.shop_report(days_back integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare today date:=(now() at time zone 'Asia/Kathmandu')::date; since date; result jsonb;
begin
 if not coalesce(public.has_role(auth.uid(),'admin'),false) then raise exception 'Admin required'; end if;
 if days_back is null or days_back not in (7,30,90) then raise exception 'Select 7, 30 or 90 days'; end if;
 since:=today-days_back+1;
 with sales as (
 select * from public.orders where created_at >= (since::timestamp at time zone 'Asia/Kathmandu') and not exclude_reports
 ), leads as (
 select i.*, exists(select 1 from public.wholesale_inquiries w where w.lead_id=i.id and w.request_kind in ('Sample','Sample and pricing')) or i.sample_status in ('Requested','Sent','Tasted') as sampled
 from public.wholesale_inquiries i where i.id=i.lead_id
 ), recent as (select * from leads where created_at >= (since::timestamp at time zone 'Asia/Kathmandu')),
 sold as (
 select i.product_name, sum(i.qty) bags,sum(i.qty*(case i.weight::text when '250g' then .25 when '500g' then .5 else 1 end)) kg,
 sum(i.qty*i.unit_price) gross from public.order_items i join sales o on o.id=i.order_id
 where o.status='fulfilled' and o.payment_state<>'refunded' group by i.product_name
 )
 select jsonb_build_object('since',since,'today',today,
 'orders',(select jsonb_build_object('placed',count(*),'waiting',count(*) filter(where status='new'),
 'confirmed',count(*) filter(where status='confirmed'),'fulfilled',count(*) filter(where status='fulfilled'),
 'cancelled',count(*) filter(where status='cancelled'),'paid',coalesce(sum(total) filter(where payment_state='paid' and status<>'cancelled'),0),
 'unpaid',count(*) filter(where status='fulfilled' and payment_state not in ('paid','refunded')),
 'refundReview',count(*) filter(where status='cancelled' and payment_state='paid')) from sales),
 'excluded',(select count(*) from public.orders where exclude_reports and created_at >= (since::timestamp at time zone 'Asia/Kathmandu')),
 'products',coalesce((select jsonb_agg(s order by s.kg desc) from sold s),'[]'::jsonb),
 'trackedOrders',(select count(*) from sales where created_at>=(select min(first_start) from store_private.shop_activity where day between since and today)),
 'activity',(select jsonb_build_object('views',coalesce(sum(views),0),'adds',coalesce(sum(adds),0),'starts',coalesce(sum(starts),0)) from store_private.shop_activity where day between since and today),
 'business',(select jsonb_build_object('newLeads',count(*),'samples',count(*) filter(where sampled),
 'converted',count(*) filter(where sampled and stage in ('First order','Repeat order')),
 'hours',round(avg(extract(epoch from (first_contact_at-created_at))/3600) filter(where first_contact_at>=created_at),1),
 'due',(select count(*) from leads where follow_up<=today and status<>'closed'),
 'recurring',(select coalesce(sum(recurring_kg),0) from leads where stage='Repeat order' and status<>'closed'),
 'missing',(select count(*) from leads where stage='Repeat order' and status<>'closed' and recurring_kg is null)) from recent),
 'articles',(select count(*) from public.blog_posts where published)
 ) into result;
 return result;
end $$;
revoke all on function public.shop_report(integer) from public,anon;
grant execute on function public.shop_report(integer) to authenticated;
