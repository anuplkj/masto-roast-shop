create schema masto_pre_orders_20261222;
revoke all on schema masto_pre_orders_20261222 from public,anon,authenticated,service_role;
do $backup$
declare t text; mismatch boolean;
begin
 for t in select tablename from pg_tables where schemaname='public' loop
  execute format('create table masto_pre_orders_20261222.%I as table public.%I',t,t);
  execute format('create temp table %I (like public.%I including constraints) on commit drop','restore_'||t,t);
  execute format('insert into pg_temp.%I select * from masto_pre_orders_20261222.%I','restore_'||t,t);
  execute format('select exists((table public.%1$I except all table pg_temp.%2$I) union all (table pg_temp.%2$I except all table public.%1$I))',t,'restore_'||t) into mismatch;
  if mismatch then raise exception 'Restore mismatch %',t; end if;
 end loop;
end $backup$;
create table masto_pre_orders_20261222.policy_snapshot as select * from pg_policies where schemaname='public';
create table masto_pre_orders_20261222.signup_snapshot as select pg_get_functiondef('public.handle_new_user()'::regprocedure) as definition;
revoke all on all tables in schema masto_pre_orders_20261222 from public,anon,authenticated,service_role;