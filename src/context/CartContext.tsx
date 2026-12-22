import { grinds, sameLine, reserved, type Grind } from "@/lib/grind";
import { cartIssue } from "@/lib/cart-check";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchProducts, type Product, type Weight } from "@/lib/api";

const KEY = "masto.cart.v2";

export interface CartItem {
  productId: string;
  slug: string;
  weight: Weight;
  qty: number;
  grind?: Grind;
}

interface CartContextValue {
  items: CartItem[];
  add: (productId: string, slug: string, weight: Weight, qty?: number, grind?: Grind) => void;
  update: (productId: string, weight: Weight, qty: number, grind?: Grind) => void;
  remove: (productId: string, weight: Weight, grind?: Grind) => void;
  clear: () => void;
  count: number;
  subtotal: number;
  productsById: Map<string, Product>;
  loading: boolean;
  invalid: boolean;
  failed: boolean;
  purchased: (lines: CartItem[]) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function readStored(): CartItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    const rows = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(rows)) return [];
    return rows.filter(i => typeof i?.productId === "string" && typeof i.weight === "string" && Number.isSafeInteger(i.qty) && i.qty > 0)
      .map(i => ({ ...i, grind: grinds.includes(i.grind) ? i.grind : grinds[0], slug: typeof i.slug === "string" ? i.slug : "" }));
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => readStored());

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* Storage unavailable */ }
  }, [items]);

  const { data: products = [], isLoading, isError } = useQuery({
    queryKey: ["products"],
    queryFn: fetchProducts,
    staleTime: 30_000,
  });

  const productsById = useMemo(() => {
    const m = new Map<string, Product>();
    for (const p of products) m.set(p.id, p);
    return m;
  }, [products]);

  const add = useCallback((productId: string, slug: string, weight: Weight, qty = 1, grind: Grind = grinds[0]) => {
    setItems((prev) => {
      const idx = prev.findIndex((i) => sameLine(i,{ productId, weight, qty: 1, grind }));
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + qty };
        return next;
      }
      return [...prev, { productId, slug, weight, qty, grind }];
    });
  }, []);

  const update = useCallback((productId: string, weight: Weight, qty: number, grind: Grind = grinds[0]) => {
    setItems((prev) =>
      prev.map((i) => (sameLine(i,{ productId, weight, qty: 1, grind }) ? { ...i, qty } : i)).filter((i) => i.qty > 0)
    );
  }, []);

  const remove = useCallback((productId: string, weight: Weight, grind: Grind = grinds[0]) => {
    setItems((prev) => prev.filter((i) => !(sameLine(i,{ productId, weight, qty: 1, grind }))));
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const purchased = useCallback((lines: CartItem[]) => {
    setItems(prev => prev.map(it => {
      const line = lines.find(l => sameLine(l,it));
      return line ? { ...it, qty: it.qty - line.qty } : it;
    }).filter(it => it.qty > 0));
  }, []);
  const invalid = items.some(it => cartIssue({ ...it, qty: reserved(items,it.productId,it.weight) }, productsById.get(it.productId)));
  const { count, subtotal } = useMemo(() => {
    let c = 0;
    let s = 0;
    for (const it of items) {
      const p = productsById.get(it.productId);
      if (!p) {
        c += it.qty;
        continue;
      }
      const v = p.variants.find((x) => x.weight === it.weight);
      if (!v) { c += it.qty; continue; }
      c += it.qty;
      s += v.price_npr * it.qty;
    }
    return { count: c, subtotal: s };
  }, [items, productsById]);

  return (
    <CartContext.Provider value={{ items, add, update, remove, clear, count, subtotal, productsById, invalid, purchased, failed: isError, loading: isLoading }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
