-- Test database with an existing shop admin. No writes survive.
begin;
do $$
declare v record; a uuid:=(select user_id from public.user_roles where role='admin' limit 1);
 k uuid:=gen_random_uuid(); o uuid; body jsonb; p uuid; n int; op text; original jsonb;
begin
 if has_function_privilege('anon','public.shop_inventory(uuid,bigint)','execute') then raise exception 'anon access'; end if;
 begin perform public.shop_inventory(); raise exception 'non admin'; exception when others then if sqlerrm<>'Admin required' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 execute 'set local role authenticated';
 p:=public.save_catalogue(jsonb_build_object('name','Phase four test','slug','test-'||k,'short_note','test'));
 select * into strict v from public.product_variants where product_id=p and weight='250g';
 select to_jsonb(pr)||jsonb_build_object('variants',(select jsonb_agg(vr order by vr.weight::text) from public.product_variants vr where vr.product_id=pr.id)) into original from public.products pr where pr.id=p;
 perform public.save_catalogue(jsonb_set(original,'{variants,0,stock}','1')||'{"stock_reason":"initial stock test"}',original);
 if not exists(select from jsonb_array_elements(public.shop_inventory()->'history') e where e->>'note'='initial stock test') then raise exception 'missing product correction'; end if;
 perform public.shop_stock_change(v.id,0,5,'roast',9,'test batch');
 n:=9;
 foreach op in array array['sample','offline','damage','waste'] loop
  perform public.shop_stock_change(v.id,n,5,op,1,''); n:=n-1;
 end loop;
 perform public.shop_stock_change(v.id,5,5,'threshold',2,'');
 begin perform public.shop_stock_change(v.id,9,2,'sample',1,'');raise exception 'stale allowed';exception when others then if sqlerrm not like 'Stock or threshold changed%' then raise;end if;end;
 begin perform public.shop_stock_change(v.id,5,2,'offline',6,'');raise exception 'negative allowed';exception when others then if sqlerrm<>'Not enough available bags' then raise;end if;end;
 begin perform public.shop_stock_change(v.id,5,2,'correction',3,'');raise exception 'no reason';exception when others then if sqlerrm not like 'Add a reason%' then raise;end if;end;
 perform public.shop_stock_change(v.id,5,2,'count',5,'test count');
 perform public.shop_stock_change(v.id,5,2,'correction',1,'test');
 execute 'reset role';
 update public.product_variants set price_npr=950 where id=v.id;
 update public.products set active=true where id=p;
 perform set_config('request.jwt.claim.sub','',true);
 body:=jsonb_build_object('name','Stock test','phone','0000000000','address','','payment','cod','delivery','pickup','total',950,'items',jsonb_build_array(jsonb_build_object('product_id',p,'weight','250g','unit_price',950,'qty',1)));
 execute 'set local role anon';
 o:=public.place_order(k,body);
 if public.place_order(k,body) is distinct from o then raise exception 'duplicate'; end if;
 begin perform public.place_order(gen_random_uuid(),body);raise exception 'oversold';exception when others then if sqlerrm not like 'Insufficient stock%' then raise;end if;end;
 execute 'reset role';
 update public.orders set status='cancelled' where id=o;
 update public.orders set status='cancelled' where id=o;
 if (select count(*) from store_private.stock_log where order_id=o)<>2 or (select stock from public.product_variants where id=v.id)<>1 then raise exception 'cancellation';end if;
 o:=public.place_order(gen_random_uuid(),body);
 update public.orders set status='fulfilled' where id=o;
 perform set_config('request.jwt.claim.sub',a::text,true);
 if (public.shop_inventory(v.id)->'history'->0->>'after_qty')::int is distinct from 0 or (select count(*) from store_private.stock_log where order_id=o)<>1 then raise exception 'fulfilled';end if;
end$$;
select 'passed' inventory;
rollback;
