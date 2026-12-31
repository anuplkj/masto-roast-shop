import {useState} from "react";
import {useQueryClient} from "@tanstack/react-query";
import {useNavigate} from "react-router-dom";
import {useCart} from "@/context/CartContext";
import {grinds,type Grind} from "@/lib/grind";
import {checkSelection,type PickBag} from "@/lib/repeat";
import {formatNPR,fetchProducts,type Product} from "@/lib/api";
import type {Tables} from "@/integrations/supabase/types";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "@/components/ui/dialog";

function GrindMenu({name,value,change}:{name:string;value:Grind;change:(v:Grind)=>void}){
  return <select aria-label={name+" grind"} className="min-h-11 w-full rounded-md border bg-background p-2 text-sm" value={value} onChange={e=>change(e.target.value as Grind)}>
    {grinds.map(g=><option key={g}>{g}</option>)}
  </select>;
}
function AddSelection({lines,pack=false}:{lines:PickBag[];pack?:boolean}){
  const {items,productsById,add,failed,loading}=useCart();
  const qc=useQueryClient(),navigate=useNavigate();
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const preview=checkSelection(lines,Array.from(productsById.values()),items);
  async function submit(){
    if(busy)return;
    setBusy(true);
    try{
      const products=await qc.fetchQuery({queryKey:["products"],queryFn:fetchProducts,staleTime:0});
      const verified=checkSelection(lines,products,items);
      if(!verified.planned){setNotice(verified.error||"Check availability.");return;}
      for(const bag of verified.planned) add(bag.productId,bag.slug,bag.weight,bag.qty,bag.grind);
      navigate("/cart");
    }catch{setNotice("Could not verify stock. Try again.");}
    finally{setBusy(false);}
  }
  return <div className="mt-4 space-y-2">
    <Button disabled={busy||loading||failed||!preview.planned} className="min-h-11 w-full" onClick={submit}>
      {busy?"Checking stock…":(pack?"Add both bags":"Add to cart")+(preview.total?" · "+formatNPR(preview.total):"")}
    </Button>
    <p role="status" className="text-sm">{failed?"Refresh to check stock.":loading?"":preview.error||notice}</p>
  </div>
}

export function DiscoveryPack({products}:{products:Product[]}){
  const [choices,setChoices]=useState<Grind[]>(["Whole beans","Whole beans"]);
  const lines:PickBag[]=[];
  for(const slug of ["ilam-washed","ilam-natural"]){
    const p=products.find(x=>x.slug===slug && x.active && !x.archived);
    const v=p?.variants.find(b=>b.weight==="250g");
    if(!p||!v||v.price_npr<=0) return null;
    lines.push({productId:p.id,name:p.name,weight:v.weight,price:v.price_npr,qty:1,grind:choices[lines.length]});
  }
  return <section className="mt-8 grid max-w-4xl gap-5 rounded-xl border bg-secondary p-5 sm:grid-cols-2 sm:p-7">
    <div>
      <p className="text-xs font-semibold uppercase tracking-widest text-accent">Tasting pair · 2 × 250 g</p>
      <h2 className="mt-2 font-serif text-3xl text-espresso">Ilam Discovery Pack</h2>
      <p className="mt-3 text-sm">Taste washed and natural coffees side by side. Choose a grind for each bag.</p>
      <p className="mt-4 font-semibold">{formatNPR(lines[0].price+lines[1].price)} · 500 g total</p>
      <p className="mt-1 text-xs text-muted-foreground">Combined list price. Each bag can be edited separately in your cart.</p>
    </div>
    <div>{lines.map((l,i)=><label className="mb-2 block text-sm" key={l.productId}>{l.name} · {l.weight}
      <GrindMenu name={l.name} value={l.grind} change={v=>setChoices(old=>old.map((g,j)=>i===j?v:g))}/>
    </label>)}<AddSelection lines={lines} pack/></div>
  </section>
}

export function BuyAgain({items}:{items:Tables<"order_items">[]}){
  const [open,setOpen]=useState(false);
  const [edits,setEdits]=useState<Record<string,{qty:number;grind:Grind}>>({});
  const {productsById}=useCart();
  const lines=items.map(i=>{
    const p=productsById.get(i.product_id??"");
    const v=p?.variants.find(x=>x.weight===i.weight);
    const grind=grinds.find(g=>g===i.grind)??grinds[0];
    return {name:p?.name??i.product_name,productId:i.product_id??"",weight:i.weight,price:v?.price_npr??0,...(edits[i.id]??{qty:i.qty,grind})};
  });
  return <><Button className="mt-2" variant="outline" onClick={()=>{setEdits({});setOpen(true)}}>Buy again</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90vh] overflow-y-auto">
      <DialogTitle>Review your coffee</DialogTitle>
      <DialogDescription>Current prices apply. Set bags to zero to skip an item. Your existing cart stays intact.</DialogDescription>
      {lines.map((l,i)=>{
        const item=items[i];
        const change=(qty:number,grind:Grind)=>setEdits(old=>({...old,[item.id]:{qty,grind}}));
        return <div key={item.id} className="border-t pt-3">
          <strong>{l.name} · {l.weight}</strong>
          <p className="mb-2 text-sm">{l.price>0?formatNPR(l.price)+" per bag"+(item.unit_price!==l.price?" · previously "+formatNPR(item.unit_price):""):"Unavailable"}</p>
          <div className="flex items-end gap-3"><label className="flex-1 text-sm">Grind<GrindMenu name={l.name} value={l.grind} change={g=>change(l.qty,g)}/></label>
            <label className="text-sm">Bags<input className="block h-11 w-20 rounded border bg-background p-2" type="number" min={0} value={l.qty} onChange={e=>change(Number(e.target.value),l.grind)}/></label>
          </div>
        </div>
      })}
      <AddSelection lines={lines}/>
    </DialogContent></Dialog></>
}
