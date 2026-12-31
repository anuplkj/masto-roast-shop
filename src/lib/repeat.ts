import { reserved, type Grind } from "./grind";
import type { Product, Weight } from "./api";
import type { CartItem } from "@/context/CartContext";

export type PickBag = { productId:string; weight:Weight; qty:number; grind:Grind; price:number; name:string };
export function checkSelection(lines:PickBag[], products:Product[], cart:CartItem[]) {
  const planned:CartItem[]=[];
  let total=0;
  for(const line of lines) {
    if(line.qty===0) continue;
    const p=products.find(x=>x.id===line.productId && x.active && !x.archived);
    const v=p?.variants.find(x=>x.weight===line.weight);
    if(!p || !v || v.price_npr<=0) return {error:line.name+" is unavailable."};
    const left=v.stock-reserved(cart,p.id,v.weight)-reserved(planned,p.id,v.weight);
    if(!Number.isSafeInteger(line.qty)||line.qty<1||line.qty>left)
      return {error:p.name+" "+v.weight+" · "+Math.max(0,left)+" more bags available."};
    if(v.price_npr!==line.price) return {error:"Prices changed. Please review the current prices."};
    total+=v.price_npr*line.qty;
    planned.push({productId:p.id,slug:p.slug,weight:v.weight,qty:line.qty,grind:line.grind});
  }
  return planned.length?{planned,total}:{error:"Select at least one bag."};
}
