-- Retire the shop-only comparison pilot. Never touch shop orders or stock.
do $$
begin
 if (select count(*) from store_private.ops_snapshot)>1
 or exists (select from store_private.ops_snapshot where captured_at <> '2026-12-22 16:57:43.59499+00'::timestamptz)
 or exists (select from store_private.pack_links where code <> 'HOUSE_BLEND' or size <> 1000)
 then raise exception 'Unexpected pilot data. Review before retiring.'; end if;
end $$;
drop function public.import_ops_snapshot(jsonb);
drop function public.operations_review();
drop table store_private.ops_snapshot;
drop table store_private.pack_links;