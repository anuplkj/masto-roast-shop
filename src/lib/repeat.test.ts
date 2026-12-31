import { expect,it } from "vitest";
import { checkSelection, type PickBag } from "./repeat";
import type {Product} from "./api";
const coffee=(id:string)=>({id,slug:id,name:id,active:true,variants:[{weight:"250g",stock:2,price_npr:950}]} as Product);
const list=[coffee("washed"),coffee("natural")];
const line:PickBag={name:"washed",productId:"washed",weight:"250g",price:950,qty:1,grind:"Espresso"};
const second:PickBag={...line,productId:"natural",grind:"Pour-over"};
it("uses both list prices and preserves grinds",()=>{
 const result=checkSelection([line,second],list,[]);
 expect(result.total).toBe(1900);
 expect(result.planned?.map(b=>b.grind)).toEqual(["Espresso","Pour-over"]);
});
it("checks all grinds and existing bags against the same stock",()=>{
 expect(checkSelection([line,{...line,grind:"Moka pot"}],list,[{...line,slug:"washed"}]).planned).toBeUndefined();
});
it("refuses the entire selection for a missing bag or stale price",()=>{
 expect(checkSelection([line,second],[list[0]],[]).planned).toBeUndefined();
 expect(checkSelection([{...line,price:800}],list,[]).planned).toBeUndefined();
});
it("allows skipping retired items without ordering zero bags",()=>{
 expect(checkSelection([line,{...second,qty:0}],[list[0]],[]).total).toBe(950);
 expect(checkSelection([{...line,qty:0}],list,[]).planned).toBeUndefined();
});
