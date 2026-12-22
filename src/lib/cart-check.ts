import type { Product } from "./api";
import type { CartItem } from "../context/CartContext";

export function cartIssue(item: CartItem, product?: Product) {
  const bag = product?.variants.find(v => v.weight === item.weight);
  if (!product?.active || !bag || !Number.isSafeInteger(bag.price_npr) || bag.price_npr <= 0)
    return "This bag is unavailable. Remove it to continue.";
  if (!Number.isSafeInteger(item.qty) || item.qty < 1) return "Choose a valid quantity.";
  if (!Number.isSafeInteger(bag.stock) || bag.stock < 1) return "Out of stock. Remove this bag to continue.";
  if (item.qty > bag.stock) return "Only " + bag.stock + " available. Reduce the quantity.";
  return null;
}
