begin;
select set_config('test.admin',(select user_id::text from public.user_roles where role='admin' limit 1),true);
set local role anon;
do $$
begin
 if exists(select from public.products where slug in ('ilam-washed','ilam-natural','house-blend','indian-arabica')) then raise exception 'Draft exposure'; end if;
 if has_function_privilege('public.save_catalogue(jsonb,jsonb)','execute') then raise exception 'Guest write'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.admin'),true);
do $$
declare pid uuid; orig jsonb; changes jsonb;
begin
 pid:=public.save_catalogue('{"name":"Test","slug":"phase2-test"}');
 select to_jsonb(p)||jsonb_build_object('variants',(select jsonb_agg(v order by v.weight) from public.product_variants v where product_id=p.id)) into orig from public.products p where p.id=pid;
 if jsonb_array_length(orig->'variants')<>3 or (orig->>'active')::bool then raise exception 'Draft mismatch'; end if;
 changes:=orig||'{"active":true,"dispatch_note":"Test","origin":"Test","roast":"Test","flavor_notes":["Test"],"brew_recommendations":["Test"]}';
 begin
  perform public.save_catalogue(jsonb_set(changes,'{variants,0,price_npr}','100'),orig);
  raise exception 'Invalid publication';
 exception when raise_exception then if sqlerrm not like 'Enter a positive price%' then raise; end if; end;
 if exists(select 1 from public.product_variants where product_id=pid and price_npr<>0) then raise exception 'Partial update'; end if;
 perform public.save_catalogue(jsonb_set(jsonb_set(jsonb_set(changes,'{variants,0,price_npr}','100'),'{variants,1,price_npr}','200'),'{variants,2,price_npr}','300'),orig);
 update public.settings set headline='Test change' where id=1;
 if not exists(select 1 from public.settings_history where actor=auth.uid() and 'headline'=any(fields)) then raise exception 'Audit failure'; end if;
 delete from public.products where id=pid;
end $$;
reset role;
select 'passed' as result;
insert into public.coupons(code,type,value,minimum_npr,max_uses) values('GRINDTEST','flat',10,1000,1);
do $$
declare bag jsonb; body jsonb; oid uuid; left_bags int;
begin
 select jsonb_build_object('product_id',v.product_id,'weight',v.weight,'unit_price',v.price_npr,'qty',1),v.stock into strict bag,left_bags from public.product_variants v join public.products p on p.id=v.product_id where p.active and stock>=4 and price_npr>=500 limit 1;
 body:=jsonb_build_object('items',jsonb_build_array(bag||'{"grind":"Espresso"}',bag||'{"grind":"French press"}'),'coupon','GRINDTEST','name','Grind test','phone','0000000000','delivery','pickup','payment','cod','total',2*(bag->>'unit_price')::int-10);
 oid:=public.place_order(gen_random_uuid(),body);
 if (select count(distinct grind) from public.order_items where order_id=oid)<>2 then raise exception 'Grind merge'; end if;
 begin
 perform public.place_order(gen_random_uuid(),body);
 raise exception 'Coupon reused';
 exception when raise_exception then if sqlerrm not like 'Coupon unavailable%' then raise; end if; end;
 if (select stock from public.product_variants where product_id=(bag->>'product_id')::uuid and weight::text=bag->>'weight')<>left_bags-2 then raise exception 'Stock error'; end if;
end $$;
select 'grind and coupon checks passed' as result;set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.admin'),true);
do $$
begin
 if (public.admin_queue('Grind test','new','',0)->>'total')::int<1 or jsonb_array_length(public.admin_queue('Grind test','new','',0)#>'{rows,0,items}')<>2 then raise exception 'Admin filtering'; end if;
end $$;
reset role;
select 'all passed' result;
rollback;
