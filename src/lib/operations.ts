export type Pack = {
  sku: string;
  name: string;
  weight: string;
  active: boolean;
  code: string | null;
  bags: number | null;
  stock: number;
  reserved: number;
  sample: boolean;
  refs: string[] | null;
};

export function comparePack(p: Pick<Pack, "bags" | "stock" | "reserved" | "sample" | "code">) {
  if (p.sample) return { available: null, message: "Excluded from reconciliation" };
  if (!p.code || p.bags === null) return { available: null, message: "Unverified · keep off sale until checked" };
  const net = p.bags - p.reserved;
  if (net < 0) return { available: 0, message: "Short by " + (-net) + " bags against open orders" };
  const gap = net - p.stock;
  return {
    available: net,
    message: gap === 0 ? "Counts match" : Math.abs(gap) + " " + (Math.abs(gap) === 1 ? "bag" : "bags") + (gap > 0 ? " below available stock in store" : " above available stock in store"),
  };
}
