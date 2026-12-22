begin;
select set_config('test.admin',(select user_id::text from public.user_roles where role='admin' limit 1),true);
set local role anon;
do $$ begin
 if has_function_privilege('public.operations_review()','execute') or has_function_privilege('public.import_ops_snapshot(jsonb)','execute') then raise exception 'Guest access'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
do $$ begin
 begin perform public.operations_review(); raise exception 'Member access'; exception when insufficient_privilege then null; end;
 begin perform public.import_ops_snapshot('{}'); raise exception 'Member upload'; exception when insufficient_privilege then null; end;
end $$;
reset role;
delete from store_private.ops_snapshot;
select set_config('request.jwt.claim.sub',current_setting('test.admin'),true);
do $$
declare
 pid uuid; vid uuid; oid uuid; req uuid; body jsonb; outcome text; pack jsonb;
 snap jsonb:=jsonb_build_object('captured_at',now(),'balances','[{"product_code":"HOUSE_BLEND","size":1000,"grams":5000}]'::jsonb);
begin
 select variant_id into strict vid from store_private.pack_links where code='HOUSE_BLEND' and size=1000;
 update public.product_variants set stock=5,price_npr=1500 where id=vid returning product_id into pid;
 update public.products set active=true where id=pid;
 if not public.import_ops_snapshot(snap) then raise exception 'Missing snapshot'; end if;
 if public.import_ops_snapshot(snap) then raise exception 'Replay'; end if;
 body:=jsonb_build_object('items',jsonb_build_array(jsonb_build_object('product_id',pid,'weight','1kg','unit_price',1500,'qty',2)),'name','Pilot test','phone','0000000000','delivery','pickup','payment','cod','total',3000);
 foreach outcome in array array['cancelled','fulfilled'] loop
 req:=gen_random_uuid();
 oid:=public.place_order(req,body);
 if public.place_order(req,body)<>oid then raise exception 'Duplicate'; end if;
 select x into strict pack from jsonb_array_elements(public.operations_review()->'packs') x where x->>'sku'=vid::text;
 if not (pack @> '{"stock":3,"reserved":2,"bags":5}' and (pack->'refs') ? oid::text) then raise exception 'Hold error %',pack; end if;
 for i in 1..2 loop
 if outcome='fulfilled' then update public.orders set status='fulfilled' where id=oid;
 else update public.orders set status='cancelled' where id=oid; end if;
 end loop;
 if outcome='fulfilled' then
 perform public.import_ops_snapshot(jsonb_set(jsonb_set(snap,'{balances,0,grams}','3000'),'{captured_at}',to_jsonb(clock_timestamp())));
 end if;
 select x into strict pack from jsonb_array_elements(public.operations_review()->'packs') x where x->>'sku'=vid::text;
 if (pack->>'reserved')::int<>0 or (pack->>'stock')::int<>(case when outcome='fulfilled' then 3 else 5 end) or pack->>'bags'<>pack->>'stock' then raise exception 'Result %',pack; end if;
 end loop;
end $$;
select 'passed' result;
rollback;