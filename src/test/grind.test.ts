import { it, expect } from "vitest";
import { grinds, sameLine, reserved } from "../lib/grind";
const bag = {productId:"a", weight:"250g", qty:1};
it("migrates old bags to whole beans",()=>expect(sameLine(bag,{...bag,grind:"Whole beans"})).toBe(true));
it("keeps five lines but shares stock between grinds",()=>{
 const cart=grinds.map(grind=>({...bag,grind}));
 expect(cart.filter(i=>sameLine(i,cart[1]))).toHaveLength(1);
 expect(reserved(cart,"a","250g")).toBe(5);
 expect(reserved(cart,"a","500g")).toBe(0);
});
