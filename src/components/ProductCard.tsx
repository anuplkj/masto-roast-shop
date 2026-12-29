import { Link } from "react-router-dom";
import { formatNPR, type Product } from "@/lib/api";
import ProductImage from "./ProductImage";

export default function ProductCard({product:p}:{product: Product}) {
  const bags = p.variants.filter(v=>v.price_npr>0 && v.stock>0);
  const cheapest = [...bags].sort((a,b)=>a.price_npr-b.price_npr)[0];
  return <Link to={"/product/"+p.slug} className="group block min-w-0 border-b border-border pb-6">
    <ProductImage className="aspect-[5/4] rounded-lg" label={p.process || undefined} src={p.image_url} alt={p.name}/>
    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs uppercase tracking-wider text-[#803923]">
      <span>{p.origin}</span><span>{p.roast && p.roast+" roast"}</span>
    </div>
    <h3 className="my-2 font-serif text-2xl text-espresso group-hover:underline">{p.name}</h3>
    <p className="text-sm">{p.flavor_notes.join(" · ") || p.short_note}</p>
    <p className="mt-2 text-sm text-muted-foreground">{p.brew_recommendations.join(" / ")}</p>
    <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm">
      <strong>{cheapest ? "From "+formatNPR(cheapest.price_npr)+" / "+cheapest.weight : "Out of stock"}</strong>
      <span>{bags.map(b=>b.weight).join(" · ")}</span>
    </div>
    {cheapest && p.dispatch_note && <p className="mt-2 text-sm text-muted-foreground">Dispatch · {p.dispatch_note}</p>}
    <span className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-espresso underline underline-offset-4">
      {cheapest ? "Choose size and grind" : "View coffee"} →
    </span>
  </Link>;
}
