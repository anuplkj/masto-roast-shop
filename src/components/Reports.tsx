import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatNPR } from "@/lib/api";
import { Button } from "@/components/ui/button";

type Report = {
  since:string; today:string; excluded:number; trackedOrders:number; articles:number;
  orders:{placed:number;waiting:number;confirmed:number;fulfilled:number;cancelled:number;paid:number;unpaid:number;refundReview:number};
  activity:{views:number;adds:number;starts:number};
  products:{product_name:string;bags:number;kg:number;gross:number}[];
  business:{newLeads:number;samples:number;converted:number;hours:number|null;due:number;recurring:number;missing:number};
};
const rate=(n:number,d:number)=>d ? (100*n/d).toFixed(1)+"%" : "—";
function Metrics({values}:{values:Record<string,string|number>}) {
  return <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Object.entries(values).map(([key,value])=>
    <div key={key} className="min-w-0 rounded-xl border bg-card p-4"><dt className="text-sm text-muted-foreground">{key}</dt>
    <dd className="mt-1 break-words text-xl font-semibold">{value}</dd></div>)}</dl>
}
export default function Reports(){
  const [days,setDays]=useState(30);
  const {data:r,isError,isFetching,refetch}=useQuery({
    queryKey:["shop-report",days],gcTime:0,retry:1,
    queryFn:async()=>{
      const {data,error}=await supabase.rpc("shop_report",{days_back:days});
      if(error) throw error;
      return data as unknown as Report;
    }
  });
  const o=r?.orders, b=r?.business, a=r?.activity;
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-serif text-2xl">Shop reports</h2>
      <div className="flex gap-2"><select aria-label="Reporting period" value={days} onChange={e=>setDays(Number(e.target.value))} className="rounded-md border bg-background px-3 text-sm">
        {[7,30,90].map(n=><option key={n} value={n}>Last {n} days</option>)}</select>
      <Button variant="outline" disabled={isFetching} onClick={()=>refetch()}>Refresh</Button></div>
    </div>
    {isError?<p role="alert">Unable to load reports. Refresh to retry.</p>:!r||!o||!a||!b?<p>Loading reports…</p>:<>
      <p className="text-sm text-muted-foreground">{r.since} to {r.today} · Nepal time · {r.excluded} orders excluded</p>
      <Metrics values={{"Orders placed":o.placed,"New":o.waiting,"Confirmed or preparing":o.confirmed,"Fulfilled":o.fulfilled,
        "Cancelled":o.cancelled,"Paid order value":formatNPR(o.paid),"Fulfilled, payment open":o.unpaid,"Cancelled, check refund":o.refundReview}}/>
      <p className="text-sm text-muted-foreground">Current status of orders placed in this period. Paid totals include delivery and discounts and exclude cancellations and refunds.</p>
      <h3 className="font-serif text-xl">Fulfilled coffee</h3>
      {!r.products.length?<p className="text-sm">No fulfilled sales in this period.</p>:<div className="overflow-x-auto">
        <table className="w-full text-left text-sm"><thead><tr><th>Coffee</th><th>Bags</th><th>kg</th><th>Before discounts</th></tr></thead>
        <tbody>{r.products.map(p=><tr key={p.product_name} className="border-t"><td className="py-3">{p.product_name}</td><td>{p.bags}</td><td>{p.kg}</td><td>{formatNPR(p.gross)}</td></tr>)}</tbody></table></div>}
      <h3 className="font-serif text-xl">Shopping activity</h3>
      <Metrics values={{"Product views":a.views,"Views with an add":a.adds,"Add rate":rate(a.adds,a.views),"Checkout starts":a.starts,"Orders per checkout start":rate(r.trackedOrders,a.starts)}}/>
      <p className="text-sm text-muted-foreground">Activity starts at rollout. Ratios compare event counts. Orders are counted from the first recorded checkout start in the period. Reloads, excluded orders, blocked tracking and visits across dates can affect the ratios. A dash means no denominator.</p>
      <h3 className="font-serif text-xl">Wholesale · businesses first seen in this period</h3>
      <Metrics values={{"New businesses":b.newLeads,"Sample leads":b.samples,"Sample leads ordering":b.converted,"Sample to order":rate(b.converted,b.samples),"Average first response":b.hours==null?"—":b.hours+" h"}}/>
      <p className="text-sm text-muted-foreground">Sample leads include requests. Orders use first or repeat order stage. Response time uses the first Contacted status.</p>
      <h3 className="font-serif text-xl">Current workload · all dates</h3>
      <Metrics values={{"Follow-ups due":b.due,"Recurring volume":b.recurring+" kg/month","Repeat accounts missing kg":b.missing,"Published articles":r.articles}}/>
    </>}
  </div>
}
