import { useQuery,useMutation,useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { Product } from "@/lib/api";
type Watch={id:string;coffee:string;weight:string;slug:string|null;ready:boolean};
function useWatches(){
  const {user}=useAuth();
  const qc=useQueryClient();
  const key=["my-watches",user?.id];
  const query=useQuery({queryKey:key,enabled:!!user,gcTime:0,retry:1,queryFn:async()=>{
    const {data,error}=await supabase.rpc("my_watches",{});
    if(error)throw error;
    return data as unknown as Watch[];
  }});
  const change=useMutation({mutationFn:async({id,on}:{id:string;on:boolean})=>{
    const {error}=await supabase.rpc("watch_bag",{bag_id:id,watching:on});
    if(error) throw new Error(error.message);
  },onSuccess:async()=>{await qc.invalidateQueries({queryKey:key});void qc.invalidateQueries({queryKey:["customers"]})}});
  return {user,query,change};
}
export function WatchList({coffee}:{coffee?:Product}){
  const {user,query,change}=useWatches();
  const sold=coffee?.variants.filter(v=>v.stock===0&&v.price_npr>0);
  const rows=query.data??[];
  if(coffee&&!sold?.length) return null;
  if(!coffee&&!rows.length&&!query.isError)return null;
  return <section className="mt-5 rounded-lg border bg-card p-4 text-sm">
    <h3 className="font-serif text-xl">{coffee?"Waiting for another size?":"Your restock list"}</h3>
    <p className="my-2 text-muted-foreground">Track availability in My Account. No bags are reserved and no emails are sent.</p>
    {!user?<Link className="underline" to={"/login?redirect="+encodeURIComponent("/product/"+coffee?.slug)}>Sign in to track sold-out bags</Link>:
     query.isError?<Button variant="outline" onClick={()=>query.refetch()}>Retry loading list</Button>:
     query.isLoading?<p>Loading…</p>:coffee?sold?.map(v=>{
       const on=rows.some(r=>r.id===v.id);
       return <Button key={v.id} variant="outline" className="mb-2 mr-2" disabled={change.isPending} onClick={()=>change.mutate({id:v.id,on:!on})}>{on?"Remove":"Track"} {v.weight}</Button>;
     }):rows.map(w=><div className="flex flex-wrap items-center justify-between gap-2 border-t py-3" key={w.id}>
       <div>{w.coffee} · {w.weight} · {w.ready&&w.slug?<Link className="font-semibold underline" to={"/product/"+w.slug+"?size="+w.weight}>Back in stock</Link>:"Waiting"}</div>
       <Button variant="outline" disabled={change.isPending} onClick={()=>change.mutate({id:w.id,on:false})}>Remove</Button>
     </div>)}
    {change.error&&<p role="alert">{change.error.message}</p>}
    {!coffee&&<button className="underline" onClick={()=>query.refetch()}>Refresh availability</button>}
  </section>
}
