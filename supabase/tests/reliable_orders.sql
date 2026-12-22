begin;

-- Run in a rollback-only transaction on staging.
insert into auth.users(id,email) values ('11111111-1111-4111-8111-111111111111','a-phase1@example.invalid'),('22222222-2222-4222-8222-222222222222','b-phase1@example.invalid');
select set_config('test.admin',(select user_id::text from public.user_roles where role='admin' limit 1),true);
insert into public.coupons(code,type,value) values('TESTPHASE1','percent',10);
update public.settings set free_shipping_threshold=3000,shipping_flat_rate=200 where id=1;
select set_config('test.bag',(select jsonb_build_object('product_id',product_id,'weight',weight,'qty',1,'unit_price',1100)::text from public.product_variants v join public.products p on v.product_id=p.id where p.active order by v.product_id,v.weight limit 1),true);
update public.product_variants set stock=3,price_npr=1100 where product_id=(current_setting('test.bag')::jsonb->>'product_id')::uuid and weight::text=current_setting('test.bag')::jsonb->>'weight';
select set_config('test.payload',jsonb_build_object('items',jsonb_build_array(current_setting('test.bag')::jsonb),'name','TEST ONLY','phone','0000000000','address','Test only','delivery','delivery','payment','cod','coupon','TESTPHASE1','total',1190)::text,true);
create function pg_temp.reject_test_line() returns trigger language plpgsql as $$
begin
 if current_setting('test.reject',true)='yes' then raise exception 'Synthetic item failure'; end if;
 return new;
end $$;
create trigger test_fail_item before insert on public.order_items for each row execute function pg_temp.reject_test_line();
set local role anon;
do $$
declare body jsonb:=current_setting('test.payload')::jsonb; k uuid:=gen_random_uuid(); a uuid;
begin
 if has_table_privilege('public.orders','select') or has_table_privilege('public.order_items','insert') then raise exception 'Guest table access'; end if;
 if public.store_settings() ? 'notification_email' then raise exception 'Internal email visible'; end if;
 begin
  perform public.place_order(gen_random_uuid(),body||jsonb_build_object('total',0));
  raise exception 'Accepted wrong total';
 exception when raise_exception then if sqlerrm not like 'Total changed%' then raise; end if; end;
 perform set_config('test.reject','yes',true);
 begin
  perform public.place_order(k,body);
  raise exception 'Line failure was ignored';
 exception when raise_exception then if sqlerrm <> 'Synthetic item failure' then raise; end if; end;
 if public.checkout_result(k) is not null then raise exception 'Orphan checkout'; end if;
 perform set_config('test.reject','no',true);
 a:=public.place_order(k,body);
 if public.checkout_result(k) is distinct from a then raise exception 'Lost response'; end if;
 if public.place_order(k,body)<>a or public.order_receipt(a,gen_random_uuid()) is not null or (public.order_receipt(a,k)#>>'{order,total}')::int is distinct from 1190 then raise exception 'Guest receipt or retry'; end if;
 perform set_config('test.key',k::text,true);
 perform set_config('test.guest',a::text,true);
end $$;
set local role authenticated;
do $$
declare body jsonb:=current_setting('test.payload')::jsonb; a uuid; b uuid;
begin
 perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
 a:=public.place_order(gen_random_uuid(),body);
 if (select count(*) from public.orders)<>1 or public.order_receipt(a) is null then raise exception 'Customer A'; end if;
 perform set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
 b:=public.place_order(gen_random_uuid(),body||'{"delivery":"pickup","address":"","total":990}'::jsonb);
 if (select count(*) from public.orders)<>1 or (select count(*) from public.order_items)<>1 or public.order_receipt(a) is not null or public.order_receipt(b) is null then raise exception 'Customer B'; end if;
 begin
  perform public.place_order(gen_random_uuid(),body);
  raise exception 'Oversold';
 exception when raise_exception then if sqlerrm not like 'Insufficient stock%' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',current_setting('test.admin'),true);
 if (select count(*) from public.orders)<>3 or (select count(*) from public.order_items)<>3 or (select count(*) from public.order_notifications)<>3 then raise exception 'Admin queue mismatch'; end if;
 update public.orders set status='cancelled' where id=b;
 update public.orders set status='cancelled' where id=b;
 if (select stock from public.product_variants where product_id=(current_setting('test.bag')::jsonb->>'product_id')::uuid and weight::text=current_setting('test.bag')::jsonb->>'weight')<>1 then raise exception 'Release mismatch'; end if;
end $$;
reset role;
do $$
declare a uuid:=current_setting('test.guest')::uuid; k uuid:=current_setting('test.key')::uuid;
begin
 if public.claim_order_email(a,gen_random_uuid(),null) is not null then raise exception 'Invalid email claim'; end if;
 if public.claim_order_email(a,k,null) is distinct from 1 then raise exception 'First claim'; end if;
 update public.order_notifications set state='failed' where order_id=a;
 if public.claim_order_email(a,k,null) is not null then raise exception 'Unauthorized retry'; end if;
 if public.claim_order_email(a,null,current_setting('test.admin')::uuid) is distinct from 2 then raise exception 'Admin retry'; end if;
 if (select count(*) from public.orders)<>3 then raise exception 'Order recreated'; end if;
end $$;
select 'passed' as regression;

rollback;
