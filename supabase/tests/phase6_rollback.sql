-- Use an isolated test shop with member and admin accounts, two stocked Ilam coffees and no prior purchases for the fixture member.
begin;
do $$
declare staff uuid:=(select user_id from public.user_roles where role='admin' limit 1);
 member_id uuid:=(select id from auth.users where not public.has_role(id,'admin') limit 1);
 bag_id uuid; body jsonb; ref uuid; baseline jsonb; stats jsonb; n int; available int; lim int;
begin
 if member_id is null or staff is null then raise exception 'Test needs admin and customer';end if;
 if has_function_privilege('anon','public.shop_customers(integer,text,text)','execute') or has_function_privilege('anon','public.my_watches()','execute') then raise exception 'anonymous access';end if;
 select v.id,v.stock,v.low_stock_at into strict bag_id,available,lim from public.product_variants v join public.products p on p.id=v.product_id where p.active and v.price_npr>0 and v.weight='500g' and not exists(select from store_private.stock_watches where member in (member_id,staff) and bag=v.id) order by stock limit 1;
 perform set_config('request.jwt.claim.sub',staff::text,true);
 execute 'set local role authenticated';
 baseline:=public.shop_customers();
 if available>0 then perform public.shop_stock_change(bag_id,available,lim,'count',0,'test');end if;
 perform set_config('request.jwt.claim.sub',member_id::text,true);
 begin perform public.shop_customers();raise exception 'member access';exception when others then if sqlerrm<>'Admin required' then raise;end if;end;
 n:=jsonb_array_length(public.my_watches());
 perform public.watch_bag(bag_id,true);
 perform public.watch_bag(bag_id,true);
 if jsonb_array_length(public.my_watches())<>n+1 then raise exception 'duplicate watch';end if;
 perform set_config('request.jwt.claim.sub',staff::text,true);
 if exists(select from jsonb_array_elements(public.my_watches()) x where x->>'id'=bag_id::text) then raise exception 'cross account';end if;
 perform public.shop_stock_change(bag_id,0,lim,'roast',1,'test');
 perform set_config('request.jwt.claim.sub',member_id::text,true);
 if not exists(select from jsonb_array_elements(public.my_watches()) x where x->>'id'=bag_id::text and (x->>'ready')::boolean) then raise exception 'restock missing';end if;
 perform public.watch_bag(bag_id,false);
 if jsonb_array_length(public.my_watches())<>n then raise exception 'unsubscribe';end if;
 begin perform public.watch_bag(bag_id,true);raise exception 'in stock watch';exception when others then if sqlerrm not like 'Availability changed%' then raise;end if;end;
 select jsonb_build_object('name','Phase six rollback','phone','0000000000','address','','payment','cod','delivery','pickup','total',sum(v.price_npr),'items',jsonb_agg(jsonb_build_object('product_id',p.id,'weight',v.weight,'unit_price',v.price_npr,'qty',1,'grind',case when p.slug='ilam-natural' then 'Pour-over' else 'Espresso' end))) into body from public.products p join public.product_variants v on v.product_id=p.id where p.slug in ('ilam-natural','ilam-washed') and v.weight='250g' and p.active;
 if jsonb_array_length(body->'items')<>2 then raise exception 'missing pair';end if;
 for j in 1..3 loop
  perform set_config('request.jwt.claim.sub',member_id::text,true);
  ref:=public.place_order(gen_random_uuid(),body);
  if (select count(distinct grind) from public.order_items where order_id=ref)<>2 then raise exception 'grinds';end if;
  perform set_config('request.jwt.claim.sub',staff::text,true);
  update public.orders set payment_state='paid',status='fulfilled',exclude_reports=(j=3) where id=ref;
 end loop;
 stats:=public.shop_customers(0,'repeat','Phase six rollback');
 if (stats->>'matches')::int<>1 or (stats#>>'{customers,0,purchases}')::int<>2 or (stats#>>'{customers,0,spent}')::int<>2*(body->>'total')::int then raise exception 'analytics';end if;
end$$;select 'passed' result;rollback;
