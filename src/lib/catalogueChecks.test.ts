import { expect, it } from "vitest";
import type { Product } from "./api";
import { matchesCoffee, productErrors } from "./catalogueChecks";

const coffee = {
  name: "Ilam Washed", slug: "ilam-washed", origin: "Nepal", active: true,
  roast: "Medium", flavor_notes: ["Honey"], brew_recommendations: ["V60"],
  dispatch_note: "Next day", variants: [{ weight: "250g", price_npr: 950, stock: 0 }],
} as Product;

it("identifies a missing dispatch estimate and allows a draft", () => {
  const incomplete = { ...coffee, dispatch_note: " " };
  expect(Object.keys(productErrors(incomplete))).toEqual(["dispatch_note"]);
  expect(productErrors({ ...incomplete, active: false })).toEqual({});
});
it("checks each bag price and stock separately", () => {
  expect(productErrors(coffee)).toEqual({});
  const variants = [{ ...coffee.variants[0], price_npr: 0, stock: -1 }];
  expect(Object.keys(productErrors({ ...coffee, variants }))).toEqual(["250g-price", "250g-stock"]);
});
it("finds coffees by combinations of notes, brew method and origin", () => {
  expect(matchesCoffee(coffee, " honey  v60 NEPAL ")).toBe(true);
  expect(matchesCoffee(coffee, "Ilam natural")).toBe(false);
  expect(matchesCoffee(coffee, "")).toBe(true);
});
