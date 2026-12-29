import type { Product } from "./api";

export function productErrors(p: Product) {
  const errors: Record<string, string> = {};
  if (!p.name.trim()) errors.name = "Enter a coffee name.";
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug))
    errors.slug = "Use lowercase letters, numbers and single hyphens.";
  if (p.active) {
    if (!p.origin?.trim()) errors.origin = "Add the coffee origin.";
    if (!p.roast?.trim()) errors.roast = "Add the roast level.";
    if (!p.dispatch_note?.trim()) errors.dispatch_note = "Enter a dispatch estimate before publishing.";
    if (!p.flavor_notes.some(s => s.trim())) errors.flavor_notes = "Add at least one tasting note.";
    if (!p.brew_recommendations.some(s => s.trim())) errors.brew_recommendations = "Add at least one brew method.";
  }
  for (const bag of p.variants) {
    if (!Number.isInteger(bag.price_npr) || bag.price_npr < (p.active ? 1 : 0))
      errors[bag.weight + "-price"] = p.active ? "Enter a whole price above zero." : "Enter zero or a positive whole price.";
    if (!Number.isInteger(bag.stock) || bag.stock < 0)
      errors[bag.weight + "-stock"] = "Enter zero or a positive whole number.";
  }
  return errors;
}

export function matchesCoffee(p: Product, query: string) {
  const words = query.trim().toLowerCase().split(/\s+/);
  const text = [p.name, p.origin, p.roast, p.process, p.short_note, ...p.flavor_notes, ...p.brew_recommendations]
    .join(" ").toLowerCase();
  return words.every(word => text.includes(word));
}
