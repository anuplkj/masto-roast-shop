-- Recover a committed order after a lost checkout response. Never put the key in a URL.
create function public.checkout_result(p_key uuid) returns uuid language sql stable security definer set search_path='' as $$
 select o.id from store_private.requests r join public.orders o on r.order_id=o.id
 where r.request_id=p_key and (o.user_id=auth.uid() or (r.guest and r.created_at>now()-interval '24 hours'))
$$;
revoke all on function public.checkout_result(uuid) from public;
grant execute on function public.checkout_result(uuid) to anon,authenticated;

-- Only the notification worker can claim work. One automatic attempt, manual admin retries.
create function public.claim_order_email(p_id uuid,p_key uuid,p_actor uuid)
returns int language plpgsql security definer set search_path='' as $$
declare n int; administrator boolean:=coalesce(public.has_role(p_actor,'admin'),false);
begin
 if not administrator and not exists(select 1 from store_private.requests where order_id=p_id and request_id=p_key) then return null; end if;
 update public.order_notifications set state='sending', attempts=attempts+1,updated_at=now(),detail=null
 where order_id=p_id and (state='pending' or (administrator and (state='failed' or (state='sending' and updated_at<now()-interval '5 minutes'))))
 and exists(select 1 from public.orders where id=p_id and status<>'cancelled')
 returning attempts into n;
 return n;
end $$;
revoke all on function public.claim_order_email(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_order_email(uuid,uuid,uuid) to service_role;
notify pgrst,'reload schema';
