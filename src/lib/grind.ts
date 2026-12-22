export const grinds = ["Whole beans", "Espresso", "Moka pot", "Pour-over", "French press"] as const;
export type Grind = typeof grinds[number];
type Bag = { productId: string; weight: string; grind?: string; qty: number };
export function sameLine(a: Bag, b: Bag) {
  return a.productId === b.productId && a.weight === b.weight && (a.grind ?? grinds[0]) === (b.grind ?? grinds[0]);
}
export function reserved(items: Bag[], id: string, weight: string) {
  return items.reduce((n,i) => n + (i.productId === id && i.weight === weight ? i.qty : 0),0);
}
