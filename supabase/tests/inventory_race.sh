#!/usr/bin/env bash
# Run against an isolated test shop via psql PG* settings. Both checkout sessions roll back.
set -euo pipefail
: "${PGDATABASE:?Select a test database using PGDATABASE}"
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
cd "$dir"
cat > reserve.sql <<'SQL'
begin;
set local lock_timeout='500ms';
do $$
declare b record;
begin
 select v.* into strict b from public.product_variants v join public.products p on v.product_id=p.id
 where p.active and v.stock between 1 and 100 and v.price_npr>0 order by v.id limit 1;
 perform public.place_order(gen_random_uuid(),jsonb_build_object('name','Race test','phone','0000000000',
 'address','','payment','cod','delivery','pickup','total',b.price_npr*b.stock,
 'items',jsonb_build_array(jsonb_build_object('product_id',b.product_id,'weight',b.weight,'unit_price',b.price_npr,'qty',b.stock))));
end$$;
SQL
( psql -X -v ON_ERROR_STOP=1 <<'SQL'
\i reserve.sql
\! touch locked
select pg_sleep(5);
rollback;
SQL
) > first.log &
pid=$!
for i in {1..100}; do [[ -f locked ]] && break; sleep .05; done
test -f locked
if psql -X -v ON_ERROR_STOP=1 -f reserve.sql > second.log 2>&1; then
  echo "Second session did not block" >&2
  exit 1
fi
grep -q 'lock timeout' second.log
grep -q 'product_variants' second.log
wait "$pid"
echo "Concurrent checkout blocked on bag stock. Both sessions rolled back."
