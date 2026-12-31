import {DiscoveryPack} from "@/components/Repeat";
import { matchesCoffee } from "@/lib/catalogueChecks";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductCard from "@/components/ProductCard";
import WhatsAppFloat from "@/components/WhatsAppFloat";
import SEO from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { fetchProducts } from "@/lib/api";

export default function Shop() {
  const { data: products = [], isLoading, isError, refetch } = useQuery({ queryKey: ["products"], queryFn: fetchProducts });
  const [query, setQuery] = useState("");
  const [roast, setRoast] = useState<string | null>(null);
  const [proc, setProc] = useState<string | null>(null);

  const active = products.filter(p=>p.active);
  const ilamPair = active.length === 2 && active.every(p=>["ilam-washed","ilam-natural"].includes(p.slug));
  const ROASTS = [...new Set(active.map(p=>p.roast).filter(Boolean))];
  const PROCESSES = [...new Set(active.map(p=>p.process).filter(Boolean))];
  const [brew,setBrew] = useState("");
  const [available,setAvailable] = useState(false);
  const methods = [...new Set(active.flatMap(p=>p.brew_recommendations))].sort();
  const filtered = useMemo(() => {
    return products
      .filter((p) => p.active && matchesCoffee(p, query))
      .filter((p) => (!roast || p.roast === roast) && (!proc || p.process === proc) && (!brew || p.brew_recommendations.includes(brew)) && (!available || p.variants.some(v=>v.price_npr>0 && v.stock>0)));
  }, [products, query, roast, proc, brew, available]);

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="Shop Coffee | Masto Artisan Roastery"
        description="Compare roast, process and brewing recommendations. Choose your grind and bag size."
        canonical="/shop"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: typeof window !== "undefined" ? window.location.origin : "" },
            { "@type": "ListItem", position: 2, name: "Shop" },
          ],
        }}
      />
      <Header />
      <section className={ilamPair ? "container max-w-5xl py-8 md:py-12" : "container py-8 md:py-12"}>
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Shop</div>
        <h1 className="mt-2 font-serif text-4xl text-espresso md:text-5xl">{ilamPair ? "Ilam, two ways" : "Find your coffee"}</h1>
        <p className="mt-3 max-w-xl text-muted-foreground">
          {ilamPair ? "Choose Washed for sweet orange and honey, or Natural for red berries and ripe plum." : "Choose a brew method or explore by roast and process."}
        </p>

        <input type="search" aria-label="Search coffees" placeholder="Search coffee, tasting notes or brew method"
          className="mt-6 min-h-11 w-full rounded-md border bg-card px-3 text-base sm:max-w-md"
          value={query} onChange={event => setQuery(event.target.value)} />
        <details open={!ilamPair} className="mt-3">
          <summary className="cursor-pointer py-2 text-sm font-medium">Filters · {filtered.length} of {active.length} coffees</summary>
          <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-xs uppercase tracking-wider text-muted-foreground">Roast:</span>
          <FilterChip label="All" active={!roast} onClick={() => setRoast(null)} />
          {ROASTS.map((r) => (
            <FilterChip key={r} label={r} active={roast === r} onClick={() => setRoast(r)} />
          ))}
          <span className="ml-4 text-xs uppercase tracking-wider text-muted-foreground">Process:</span>
          <FilterChip label="All" active={!proc} onClick={() => setProc(null)} />
          {PROCESSES.map((r) => (
            <FilterChip key={r} label={r} active={proc === r} onClick={() => setProc(r)} />
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
          <select aria-label="Brew method" className="rounded-md border bg-card p-2" value={brew} onChange={e=>setBrew(e.target.value)}><option value="">All brew methods</option>{methods.map(m=><option key={m}>{m}</option>)}</select>
          <label><input type="checkbox" checked={available} onChange={e=>setAvailable(e.target.checked)}/> In stock only</label>
          <button className="underline" onClick={()=>{setQuery("");setBrew("");setProc(null);setRoast(null);setAvailable(false)}}>Clear filters</button>
          <span role="status" className="text-muted-foreground">{filtered.length} coffees</span>
        </div>
        </details>
        {isError ? <Button onClick={()=>refetch()}>Could not load coffee. Retry</Button> : isLoading ? (
          <p className="mt-12 text-center text-muted-foreground">Loading…</p>
        ) : (
          <>
            <div className={"mt-6 grid gap-6 sm:grid-cols-2 " + (ilamPair ? "max-w-4xl" : "lg:grid-cols-3")}>
              {filtered.map((p) => <ProductCard key={p.id} product={p} />)}
            </div>
            {!roast && !proc && !brew && !available && !query.trim() && <DiscoveryPack products={active}/>}
            {filtered.length === 0 && (
              <div role="status" className="mt-8 text-center text-muted-foreground">
                <p>No coffees match your search and filters.</p>
                <Button variant="link" onClick={() => {setQuery("");setBrew("");setProc(null);setRoast(null);setAvailable(false)}}>Show all coffees</Button>
              </div>
            )}
          </>
        )}
      </section>
      <Footer />
      <WhatsAppFloat />
    </div>
  );
}

function FilterChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <Button
      type="button"
      aria-pressed={active} variant={active ? "default" : "outline"}
      size="default"
      onClick={onClick}
      className={active ? "bg-espresso text-cream hover:bg-espresso/90" : ""}
    >
      {label}
    </Button>
  );
}
