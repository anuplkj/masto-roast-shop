import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {formatNPR} from "@/lib/api";
import {supabase} from "@/integrations/supabase/client";

type Overview={
 total:number; repeat:number; inactive:number; matches:number; average:number|null;
 watches:{coffee:string;weight:string;interested:number;stock:number;ready:boolean}[];
 customers:{customer:string;phone:string;guest:boolean;inactive:boolean;spent:number;average:number;purchases:number;latest:string;gap_days:number|null;coffee:string|null;grind:string|null}[];
};
export default function Customers(){
 const [segment,setSegment]=useState("all");
 const [term,setTerm]=useState("");
 const [page,setPage]=useState(0);
 const {data,isError,isFetching,refetch}=useQuery({queryKey:["customers",page,segment,term],gcTime:0,retry:1,
   queryFn:async()=>{
     const {data,error}=await supabase.rpc("shop_customers",{page_no:page,segment,term});
     if(error)throw error;
     return data as unknown as Overview;
   }});
 return <div className="space-y-5">
   <div className="flex items-center justify-between"><h2 className="font-serif text-2xl">Customer activity</h2>
     <Button disabled={isFetching} variant="outline" onClick={()=>refetch()}>Refresh</Button></div>
   <p className="text-sm text-muted-foreground">Paid and fulfilled purchases only, excluding test orders. Guest orders are grouped by phone and kept separate from member accounts. Shared numbers can group different buyers.</p>
   {data&&<><dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
     {Object.entries({"One purchase":data.total-data.repeat,"Repeat buyers":data.repeat,"Inactive · 60 days":data.inactive,"Average order":data.average===null?"—":formatNPR(data.average)}).map(([k,v])=>
       <div key={k} className="rounded-xl border bg-card p-4"><dt className="text-sm">{k}</dt><dd className="text-xl font-semibold">{v}</dd></div>)}
   </dl>
   <section className="rounded-xl border bg-card p-4"><h3 className="font-serif text-xl">Restock demand</h3>
     {!data.watches.length?<p className="text-sm">No sizes are being tracked yet.</p>:data.watches.map((w,i)=>
       <div key={i} className="mt-2 flex flex-wrap justify-between gap-2 border-t pt-2 text-sm">
         <strong>{w.coffee} · {w.weight}</strong><span>Watching · {w.interested}</span><span>{w.ready?"Available":"Unavailable"} · {w.stock} bags</span>
       </div>)}
   </section></>}
   <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setPage(0);setTerm(String(new FormData(e.currentTarget).get("buyer")||"").trim())}}>
     <Input name="buyer" type="search" placeholder="Name or phone" aria-label="Name or phone" maxLength={100} className="max-w-xs"/>
     <Button variant="outline">Search</Button>
     <select className="rounded-md border bg-background p-2 text-sm" aria-label="Customer group" value={segment} onChange={e=>{setPage(0);setSegment(e.target.value)}}>
       <option value="all">All buyers</option><option value="once">One purchase</option><option value="repeat">Repeat buyers</option><option value="inactive">Inactive for 60 days</option>
     </select>
   </form>
   {isError?<p role="alert">Could not load customer data. Refresh to retry.</p>:!data?<p>Loading…</p>:<>
    <p className="text-sm">{data.matches} buyers · Favourites by number of bags</p>
    {data.customers.map((c,i)=><article className="grid gap-2 rounded-xl border bg-card p-4 text-sm md:grid-cols-3" key={i}>
      <div><strong>{c.customer}</strong> · {c.guest?"Guest":"Member"}<p>{c.phone}</p>
      <p>Last order · {new Date(c.latest).toLocaleDateString("en-GB",{timeZone:"Asia/Kathmandu"})}{c.inactive?" · Inactive":""}</p></div>
      <div><strong>{formatNPR(c.spent)}</strong> · {c.purchases} orders<p>Average {formatNPR(c.average)}</p>{c.gap_days!==null&&<p>{c.gap_days} days between orders on average</p>}</div>
      <div>{c.coffee}<p>{c.grind}</p></div>
    </article>)}
    <div className="flex gap-2"><Button variant="outline" disabled={!page} onClick={()=>setPage(page-1)}>Previous</Button>
    <Button variant="outline" disabled={(page+1)*20>=data.matches} onClick={()=>setPage(page+1)}>Next</Button></div>
   </>}
 </div>
}
