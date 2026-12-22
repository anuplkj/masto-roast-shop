import { describe, expect, it } from "vitest";
import { cartIssue } from "../lib/cart-check";
import type { Product } from "../lib/api";

const line = { productId: "coffee", slug: "coffee", weight: "250g" as const, qty: 2 };
const product = { active: true, variants: [{ weight: "250g", stock: 2, price_npr: 800 }] } as Product;
describe("cart verification", () => {
  it("accepts the final available bags", () => expect(cartIssue(line,product)).toBeNull());
  it("blocks unavailable products and missing weights", () => {
    expect(cartIssue(line)).toBeTruthy();
    expect(cartIssue(line,{...product,active:false})).toBeTruthy();
    expect(cartIssue(line,{...product,variants:[]})).toBeTruthy();
  });
  it.each([0,-1,0.5,3])("rejects quantity %s", qty => expect(cartIssue({...line,qty},product)).toBeTruthy());
  it("rejects zero prices", () => expect(cartIssue(line,{...product,variants:[{...product.variants[0],price_npr:0}]})).toBeTruthy());
});
