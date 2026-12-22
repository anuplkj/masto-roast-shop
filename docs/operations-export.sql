-- Run in Masto Production only. Copy the snapshot cell into the webstore Operations tab.
select jsonb_build_object('captured_at',now(),'balances',coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb)) as snapshot
from (
 select product_code,size,sum(grams)::bigint as grams
 from public.fc04_on_hand
 where size in (250,500,1000)
 group by product_code,size
) t;