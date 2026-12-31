import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatNPR } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";

type Bag = {id:string; coffee:string; weight:string; grams:number; price:number; stock:number; threshold:number; ledger:number|null; last_count:string|null; active:boolean; archived:boolean};
type Entry = {id:number; coffee:string; weight:string; before_qty:number; after_qty:number; kind:string; note:string|null; happened_at:string; order_id:string|null};
const actions = {
  roast:"Add roasted bags", offline:"Offline sale", sample:"Samples", damage:"Damaged bags",
  waste:"Wastage", correction:"Correct balance", count:"Physical count", threshold:"Low-stock threshold"
};
type Action = keyof typeof actions;
const names:Record<string,string> = {...actions,checkout:"Online order",cancelled:"Cancelled order",opening:"Opening balance",removed:"Removed"};
const time = (s:string) => new Date(s).toLocaleString("en-GB",{timeZone:"Asia/Kathmandu",dateStyle:"medium",timeStyle:"short"});
const state = (b:Bag) => b.stock === 0 ? "Out of stock" : b.stock <= b.threshold ? "Low stock" : "In stock";
const scope = (b:Bag) => b.archived ? "Archived" : b.active ? "Live" : "Draft";
const select = "rounded-md border bg-background p-2 text-sm max-w-full";
const delta = (n:number) => n>0 ? "+"+n : String(n);
export default function Inventory() {
  const qc=useQueryClient();
  const [visibility,setVisibility]=useState("Live");
  const [filter,setFilter]=useState("All stock");
  const [query,setQuery]=useState("");
  const [selected,setSelected]=useState("");
  const [pages,setPages]=useState<number[]>([]);
  const [editor,setEditor]=useState<{bag:Bag; action:Action}|null>(null);
  const [saving,setSaving]=useState(false);
  const cursor=pages[pages.length-1];
  const {data,isError,isFetching,refetch}=useQuery({
    queryKey:["shop-inventory",selected,cursor],gcTime:0,retry:1,
    queryFn:async()=>{
      const {data,error}=await supabase.rpc("shop_inventory",{bag:selected||null,older_than:cursor??null});
      if(error) throw error;
      return data as unknown as {bags:Bag[];history:Entry[]};
    }
  });
  const rows=(data?.bags??[]).filter(b=>(visibility==="All coffees"||scope(b)===visibility) &&
    (filter==="All stock"||filter===state(b)||(filter==="Mismatch"&&b.ledger!==b.stock)) &&
    (b.coffee+" "+b.weight).toLowerCase().includes(query.trim().toLowerCase()));
  const sum=(fn:(b:Bag)=>number)=>rows.reduce((s,b)=>s+fn(b),0);
  function historyFor(id:string){setSelected(id);setPages([])}
  async function save(b:Bag,action:Action,amount:number,reason:string){
    setSaving(true);
    try {
      const {error}=await supabase.rpc("shop_stock_change",{bag:b.id,expected:b.stock,expected_limit:b.threshold,operation:action,amount,reason});
      if(error) throw new Error(error.message);
      setEditor(null);
      historyFor(b.id);
      toast({title:"Inventory saved",description:b.coffee+" · "+b.weight});
      for(const key of ["shop-inventory","admin-products","products","product"]) void qc.invalidateQueries({queryKey:[key]});
    } catch(err) {
      toast({title:"Check the latest balance before retrying",description:err instanceof Error?err.message:"Refresh inventory",variant:"destructive"});
      void refetch();
    } finally {setSaving(false)}
  }
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-serif text-2xl">Available inventory</h2>
      <Button variant="outline" disabled={isFetching} onClick={()=>{setPages([]);void refetch()}}>Refresh</Button>
    </div>
    <p className="text-sm text-muted-foreground">Totals follow the filters. Count only available bags, excluding those reserved for online orders. Retail value uses current prices.</p>
    <div className="flex flex-wrap gap-2">
      <Input className="max-w-xs" aria-label="Find coffee or size" placeholder="Coffee or bag size" value={query} onChange={e=>setQuery(e.target.value)}/>
      <select className={select} aria-label="Visibility" value={visibility} onChange={e=>setVisibility(e.target.value)}>{["Live","Draft","Archived","All coffees"].map(v=><option key={v}>{v}</option>)}</select>
      <select className={select} aria-label="Stock level" value={filter} onChange={e=>setFilter(e.target.value)}>{["All stock","Low stock","Out of stock","In stock","Mismatch"].map(v=><option key={v}>{v}</option>)}</select>
    </div>
    {isError?<p role="alert">Inventory could not be verified. Refresh to retry.</p>:!data?<p>Loading balances…</p>:<>
      <div className="grid gap-3 sm:grid-cols-3">{[["Available bags",sum(b=>b.stock)],["Weight",(sum(b=>b.grams*b.stock)/1000).toLocaleString("en-IN")+" kg"],["Retail value",formatNPR(sum(b=>b.stock*b.price))]].map(([k,v])=><div className="rounded-xl border bg-card p-4" key={k}><div className="text-xs uppercase tracking-wider text-muted-foreground">{k}</div><strong className="text-xl">{v}</strong></div>)}</div>
      {!rows.length&&<p>No matching bag sizes.</p>}
      <div className="divide-y rounded-xl border">{rows.map(b=><div key={b.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-40"><strong>{b.coffee} · {b.weight}</strong>
          <p className="text-sm">{scope(b)} · {formatNPR(b.price)} / bag</p>
          <p className="text-xs text-muted-foreground">{b.last_count?"Counted "+time(b.last_count)+" NPT":"No physical count yet"}</p>
        </div>
        <div><strong>{b.stock} bags · {b.stock*b.grams/1000} kg</strong>
          <p className={b.stock<=b.threshold?"text-sm text-amber-800":"text-sm"}>{state(b)} · Alert at {b.threshold}</p>
          {b.ledger!==b.stock&&<p role="alert" className="text-destructive">Mismatch · log shows {b.ledger??"no entry"}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={()=>{historyFor(b.id);document.getElementById("stock-log")?.scrollIntoView()}}>History</Button>
          <Button variant="outline" onClick={()=>setEditor({bag:b,action:"count"})}>Count</Button>
          <Button onClick={()=>setEditor({bag:b,action:"roast"})}>Adjust</Button>
        </div>
      </div>)}</div>
      <div id="stock-log" className="flex flex-wrap items-center justify-between gap-2 pt-4">
        <h2 className="font-serif text-2xl">Movement history</h2>
        <select className={select} aria-label="Movement history by size" value={selected} onChange={e=>historyFor(e.target.value)}>
          <option value="">All movements</option>{data.bags.map(b=><option value={b.id} key={b.id}>{b.coffee} · {b.weight}</option>)}
        </select>
      </div>
      <p className="text-xs text-muted-foreground">Nepal time · History starts with the opening balance at rollout.</p>
      {data.history.slice(0,25).map(m=><div className="flex flex-wrap justify-between gap-2 border-b pb-3 text-sm" key={m.id}>
        <div className="min-w-0 break-words"><strong>{m.coffee} · {m.weight}</strong> · {names[m.kind]??m.kind}
          <div className="text-xs text-muted-foreground">{time(m.happened_at)}</div>
          {m.note&&<p>{m.note}</p>}
          {m.order_id&&<details><summary className="cursor-pointer">Order {m.order_id.slice(0,8).toUpperCase()}</summary><code className="break-all">{m.order_id}</code></details>}
        </div>
        <span>{m.before_qty} → {m.after_qty} bags ({delta(m.after_qty-m.before_qty)})</span>
      </div>)}
      <div className="flex gap-2"><Button variant="outline" disabled={!pages.length} onClick={()=>setPages(pages.slice(0,-1))}>Newer</Button>
      <Button variant="outline" disabled={data.history.length<=25} onClick={()=>setPages([...pages,data.history[24].id])}>Older</Button></div>
    </>}
    {editor&&<Adjust {...editor} saving={saving} close={()=>setEditor(null)} save={save}/>}
  </div>
}

function Adjust({bag:b,action,saving,close,save}:{bag:Bag;action:Action;saving:boolean;close:()=>void;save:(b:Bag,a:Action,n:number,r:string)=>Promise<void>}) {
  const [op,setOp]=useState(action);
  const [value,setValue]=useState("");
  const [reason,setReason]=useState("");
  const n=Number(value);
  const recount=op==="count"||op==="correction";
  const limit=op==="threshold";
  const balance=recount?n:limit?b.stock:op==="roast"?b.stock+n:b.stock-n;
  const valid=value!==""&&Number.isSafeInteger(n)&&n>=(recount||limit?0:1)&&balance>=0&&
    (op!=="correction"||balance!==b.stock)&&(!limit||n!==b.threshold)&&(!recount||reason.trim().length>0);
  return <Dialog open onOpenChange={open=>{if(!open&&!saving)close()}}>
    <DialogContent className="max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle>{b.coffee} · {b.weight}</DialogTitle>
        <DialogDescription>{b.stock} available bags · Low-stock alert at {b.threshold}</DialogDescription></DialogHeader>
      <form className="grid gap-4 text-sm" onSubmit={e=>{e.preventDefault();if(valid&&!saving)void save(b,op,n,reason.trim())}}>
        <label>Movement<select className={select+" mt-1 block w-full"} value={op} onChange={e=>{setOp(e.target.value as Action);setValue("");setReason("")}}>
          {Object.entries(actions).map(([key,name])=><option key={key} value={key}>{name}</option>)}
        </select></label>
        {recount&&<p>Count bags available for sale. Exclude stock already reserved for orders. Saving replaces the available quantity.</p>}
        <label>{limit?"Alert at or below this many bags":recount?"New available quantity":op==="roast"?"Bags to add":"Bags to remove"}
          <Input type="number" inputMode="numeric" min={recount||limit?0:1} step={1} required value={value} onChange={e=>setValue(e.target.value)}/>
        </label>
        {!limit&&<label>{recount?"Reason or count reference":"Note (optional)"}<Input required={recount} maxLength={240} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
        {value!==""&&<p aria-live="polite" className="rounded bg-secondary p-3">
          {limit?"Alert at "+n+" bags":balance<0?"Not enough available bags":b.stock+" → "+balance+" bags ("+delta(balance-b.stock)+")"}
        </p>}
        <div className="flex gap-2 justify-end">
          <Button type="button" variant="outline" disabled={saving} onClick={close}>Cancel</Button>
          <Button type="submit" disabled={!valid||saving}>{saving?"Saving…":limit?"Save threshold":recount?"Save balance":"Record movement"}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
}
