-- Shared by staging tests and order alerts. No customer identifiers stored.
create table store_private.mail_slots (reserved_at timestamptz not null);
revoke all on store_private.mail_slots from public, anon, authenticated;
alter table store_private.mail_slots enable row level security;

create function public.reserve_shop_mail_slot() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  stamp timestamptz;
begin
  perform pg_advisory_xact_lock(382915, 801);
  stamp := clock_timestamp();
  delete from store_private.mail_slots where reserved_at <= stamp - interval '24 hours';
  if (select count(*) from store_private.mail_slots) >= 80 then
    return false;
  end if;
  insert into store_private.mail_slots values (stamp);
  return true;
end;
$$;
revoke all on function public.reserve_shop_mail_slot() from public, anon, authenticated;
grant execute on function public.reserve_shop_mail_slot() to service_role;
