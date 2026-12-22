-- Webstore only. No credentials or outbound connection to Operations.
create table store_private.pack_links (
 variant_id uuid primary key references public.product_variants(id) on delete cascade,
 code text not null check (btrim(code) <> ''),
 size integer not null check (size in (250,500,1000)),
 unique(code,size)
);
create table store_private.ops_snapshot (
 singleton boolean primary key default true check(singleton),
 captured_at timestamptz not null,
 balances jsonb not null
);
revoke all on store_private.pack_links, store_private.ops_snapshot from public,anon,authenticated;
insert into store_private.pack_links(variant_id,code,size)
select v.id,'HOUSE_BLEND',1000 from public.product_variants v join public.products p on p.id=v.product_id
where p.slug='house-blend' and v.weight::text='1kg';

create function public.import_ops_snapshot(snapshot jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
declare ts timestamptz; rows_in jsonb;
begin
 if not coalesce(public.has_role(auth.uid(),'admin'),false) then raise insufficient_privilege; end if;
 ts:=(snapshot->>'captured_at')::timestamptz;
 rows_in:=snapshot->'balances';
 if ts is null or not isfinite(ts) or ts>clock_timestamp()+interval '1 minute'
 or jsonb_typeof(rows_in) is distinct from 'array' or jsonb_array_length(rows_in)>2000
 then raise exception 'Invalid stock snapshot'; end if;
 if exists(select from jsonb_to_recordset(rows_in) x(product_code text,size int,grams bigint)
 where product_code is null or product_code !~ '^[A-Za-z0-9_. -]{1,100}$' or btrim(product_code)=''
 or size is null or size not in (250,500,1000) or grams is null)
 or exists(select from jsonb_to_recordset(rows_in) x(product_code text,size int) group by product_code,size having count(*)>1)
 then raise exception 'Invalid or duplicate pack'; end if;
 insert into store_private.ops_snapshot(captured_at,balances)
 select ts,coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from jsonb_to_recordset(rows_in) x(product_code text,size int,grams bigint)
 on conflict(singleton) do update set captured_at=excluded.captured_at,balances=excluded.balances
 where store_private.ops_snapshot.captured_at<excluded.captured_at;
 return found;
end $$;

create function public.operations_review() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not coalesce(public.has_role(auth.uid(),'admin'),false) then raise insufficient_privilege; end if;
 with physical as (
 select x.* from store_private.ops_snapshot s cross join lateral jsonb_to_recordset(s.balances) x(product_code text,size int,grams bigint)
 ), holds as (
 select i.product_id,i.weight,sum(i.qty) qty,array_agg(distinct o.id) refs
 from public.order_items i join public.orders o on o.id=i.order_id
 where o.status in ('new','confirmed') group by i.product_id,i.weight
 ), packs as (
 select v.id sku,p.name,v.weight,v.stock,p.active,
 p.id in (select id from public.products where slug in ('himalayan-sunrise','monastery-blend','espresso-noir','annapurna-natural','harvest-reserve','valley-decaf')) sample,
 l.code,coalesce(h.qty,0) reserved,h.refs,
 case when b.grams>=0 and b.grams%b.size=0 then b.grams/b.size end bags
 from public.product_variants v join public.products p on p.id=v.product_id
 left join store_private.pack_links l on l.variant_id=v.id and l.size=case v.weight::text when '1kg' then 1000 when '250g' then 250 when '500g' then 500 end
 left join physical b on b.product_code=l.code and b.size=l.size
 left join holds h on h.product_id=v.product_id and h.weight=v.weight
 where not p.archived or h.qty>0
 )
 select jsonb_build_object('captured_at',(select captured_at from store_private.ops_snapshot),
 'packs',coalesce((select jsonb_agg(to_jsonb(packs) order by sample,name,weight) from packs),'[]'::jsonb),
 'unmapped',coalesce((select jsonb_agg(to_jsonb(b)) from physical b where not exists(select from store_private.pack_links l where l.code=b.product_code and l.size=b.size)),'[]'::jsonb))
 into result;
 return result;
end $$;
revoke all on function public.operations_review(),public.import_ops_snapshot(jsonb) from public,anon,authenticated;
grant execute on function public.operations_review(),public.import_ops_snapshot(jsonb) to authenticated;