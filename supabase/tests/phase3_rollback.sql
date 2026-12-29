-- Run on a test database with an admin, a customer and one stocked product.
begin;
do $$
declare v record; n int; fee int; payload jsonb; oid uuid; k uuid; staff uuid:=(select user_id from public.user_roles where role='admin' limit 1);
begin
 select a.* into strict v from public.product_variants a join public.products b on b.id=a.product_id where b.active and a.stock>=1 limit 1 for update of a;
 update public.settings set shipping_flat_rate=200,free_shipping_threshold=5000 where id=1;
 insert into public.coupons(code,type,value) values ('PHASE3ROLLBACK','percent',10);
 for i in 1..7 loop
 n:=case i when 1 then 4999 when 2 then 5000 when 7 then 5000 when 3 then 5001 else 1000 end;
 fee:=case i when 1 then 200 when 5 then 350 when 7 then 200 when 6 then 200 else 0 end;
 if i=5 then update public.settings set outside_rate=350 where id=1; end if;
 update public.product_variants set price_npr=n where id=v.id;
 k:=gen_random_uuid();
 payload:=jsonb_build_object('name','Phase three rollback','phone','0000000000','address','Test location','payment','cod','delivery',case when i=4 then 'pickup' else 'delivery' end,'zone',case when i=5 then 'outside' else 'valley' end,'total',n+fee,'items',jsonb_build_array(jsonb_build_object('product_id',v.product_id,'weight',v.weight,'unit_price',n,'qty',1)));
 if i=7 then payload:=payload || '{"coupon":"PHASE3ROLLBACK","total":4700}'::jsonb; end if;
 if i=1 then
 begin
 perform public.place_order(gen_random_uuid(),payload||'{"total":4999}'::jsonb);
 raise exception 'invalid fee accepted';
 exception when others then if sqlerrm<>'Total changed. Refresh your cart.' then raise; end if; end;
 end if;
 oid:=public.place_order(k,payload);
 if public.place_order(k,payload) is distinct from oid or (public.order_receipt(oid,k)#>>'{order,shipping}')::integer is distinct from fee then raise exception 'wrong fee or duplicate'; end if;
 update public.orders set status='confirmed' where id=oid;
 update public.orders set packing_stage='packing' where id=oid;
 begin
 update public.orders set packing_stage=case when i=4 then 'dispatched' else 'ready_for_pickup' end where id=oid;
 raise exception 'wrong method allowed';
 exception when others then if sqlerrm not like 'Check the order stage%' then raise; end if; end;
 update public.orders set packing_stage=case when i=4 then 'ready_for_pickup' else 'dispatched' end where id=oid;
 if (public.order_receipt(oid,k)#>>'{order,payment_state}') is distinct from 'unpaid' then raise exception 'automatic payment'; end if;
 update public.orders set payment_state='pending_verification' where id=oid;
 update public.orders set payment_state='paid' where id=oid;
 update public.orders set status='cancelled' where id=oid;
 update public.orders set payment_state='refunded' where id=oid;
 if (select stock from public.product_variants where id=v.id)<>v.stock then raise exception 'stock'; end if;
 end loop;
 perform set_config('request.jwt.claim.sub',staff::text,true);
 perform set_config('request.jwt.claim.sub','',true);
 k:=gen_random_uuid();
 oid:=public.place_order(k,payload);
 perform set_config('request.jwt.claim.sub',(select id::text from auth.users where not public.has_role(id,'admin') limit 1),true);
 execute 'set local role authenticated';
 update public.orders set payment_state='paid' where id=oid;
 if found then raise exception 'non-admin payment'; end if;
 perform set_config('request.jwt.claim.sub',staff::text,true);
 update public.orders set status='confirmed' where id=oid;
 if not found then raise exception 'admin denied'; end if;
 update public.orders set packing_stage='packing' where id=oid;
 update public.orders set packing_stage='dispatched' where id=oid;
 update public.orders set status='fulfilled' where id=oid;
 update public.orders set payment_state='paid' where id=oid;
 if not exists(select 1 from public.orders where id=oid and status='fulfilled' and payment_state='paid' and packing_stage is null) then raise exception 'fulfilment'; end if;
 execute 'reset role';
 if (select stock from public.product_variants where id=v.id)<>v.stock-1 then raise exception 'fulfilled stock'; end if;
 if (public.admin_queue('Phase three rollback','payment:refunded','',0)->>'total')::int<>7 then raise exception 'filter'; end if;
end$$;select 'passed' as checkout;rollback;
