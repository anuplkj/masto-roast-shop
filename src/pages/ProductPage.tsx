import {WatchList} from "@/components/StockWatches";
import {useSearchParams} from "react-router-dom";
import { shopEvent } from "@/lib/shopEvent";
import { sampleCoffees } from "@/lib/sampleCoffees.js";
import { grinds, reserved, type Grind } from "@/lib/grind";
import { useRef, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Minus, Plus, ShoppingBag, ArrowLeft } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductImage from "@/components/ProductImage";
import ProductCard from "@/components/ProductCard";
import WhatsAppFloat from "@/components/WhatsAppFloat";
import SEO from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { fetchProductBySlug, fetchProducts, formatNPR, type Weight } from "@/lib/api";
import { useCart } from "@/context/CartContext";
import { toast } from "@/hooks/use-toast";

export default function ProductPage() {
  const { slug } = useParams();
  const [params]=useSearchParams();
  const requested=params.get("size");
  const { data: product, isLoading } = useQuery({
    queryKey: ["product", slug],
    queryFn: () => fetchProductBySlug(slug!),
    enabled: !!slug,
  });
  const { data: allProducts = [] } = useQuery({ queryKey: ["products"], queryFn: fetchProducts });
  const visit=useRef({id:"",added:false});
  useEffect(()=>{
    if(product?.active && product.id!==visit.current.id){
      visit.current={id:product.id,added:false};
      shopEvent("view");
    }
  },[product?.id,product?.active]);
  const [grind,setGrind] = useState<Grind>("Whole beans");
  const { add, items } = useCart();
  const [weight, setWeight] = useState<Weight>("250g");
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (product?.variants.length) {
      setQty(1); setGrind("Whole beans");
      const inStock = product.variants.find((v) => v.stock > 0);
      const chosen=product.variants.find(v=>v.weight===requested && v.stock>0 && v.price_npr>0);
      setWeight((chosen ?? inStock ?? product.variants[0]).weight);
    }
  }, [product,requested]);

  const related = useMemo(() => {
    if (!product) return [];
    return allProducts.filter((p) => p.active && p.id !== product.id).slice(0, 3);
  }, [allProducts, product]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="container py-24 text-center text-muted-foreground">Loading…</div>
      </div>
    );
  }

  if (!product?.active) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="container py-24 text-center">
          <h1 className="font-serif text-3xl">Coffee not found</h1>
          <Button asChild className="mt-6"><Link to="/shop">Back to shop</Link></Button>
        </div>
        <Footer />
      </div>
    );
  }

  const variant = product.variants.find((v) => v.weight === weight) ?? product.variants[0];
  const stock = variant?.stock ?? 0;
  const price = variant?.price_npr ?? 0;
  const remaining = stock - reserved(items,product.id,weight);
  const outOfStock = stock <= 0 || price <= 0;

  const handleAdd = () => {
    if (!variant || outOfStock || qty > remaining) return;
    add(product.id, product.slug, variant.weight, qty, grind);
    if(!visit.current.added){visit.current.added=true;shopEvent("add");}
    toast({ title: "Added to cart", description: `${product.name} (${variant.weight} · ${grind}) × ${qty}` });
  };

  const seoDesc =
    product.seo_description ||
    product.description ||
    `${product.name} — ${product.short_note || "Specialty coffee roasted in Hattiban, Lalitpur."}`;
  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: seoDesc,
    image: product.image_url ? [product.image_url] : undefined,
    brand: { "@type": "Brand", name: "Masto Artisan Roastery" },
    category: "Coffee",
    offers: product.variants.map((v) => ({
      "@type": "Offer",
      sku: v.id,
      name: `${product.name} — ${v.weight}`,
      price: v.price_npr,
      priceCurrency: "NPR",
      availability: v.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: typeof window !== "undefined" ? window.location.href : "",
    })),
  };
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: typeof window !== "undefined" ? window.location.origin : "" },
      { "@type": "ListItem", position: 2, name: "Shop", item: typeof window !== "undefined" ? `${window.location.origin}/shop` : "" },
      { "@type": "ListItem", position: 3, name: product.name },
    ],
  };

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title={`${product.name} — ${product.origin || "Masto Coffee"}`}
        description={seoDesc}
        canonical={`/product/${product.slug}`}
        image={product.image_url ?? undefined}
        type="product"
        noindex={sampleCoffees.has(product.slug)}
        jsonLd={sampleCoffees.has(product.slug) ? undefined : [productJsonLd, breadcrumbJsonLd]}
      />
      <Header />
      <div className="container py-4">
        <Link to="/shop" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> All coffee
        </Link>
      </div>

      <section className="container grid gap-5 md:gap-10 pb-16 md:grid-cols-2">
        <ProductImage className="aspect-[5/3] md:aspect-square rounded-xl" label={product.process ?? undefined} src={product.image_url} alt={product.name} />

        <div>
          {product.origin && <div className="text-xs uppercase tracking-[0.2em] text-accent">{product.origin}</div>}
          <h1 className="mt-2 font-serif text-3xl leading-tight text-espresso md:text-5xl">{product.name}</h1>
          {product.short_note && <p className="mt-3 text-lg text-muted-foreground">{product.short_note}</p>}

          <div className="mt-4 text-2xl font-medium" aria-live="polite">{price > 0 ? formatNPR(price) : "Unavailable"}</div>
          {outOfStock ? (
            <div className="mt-1 text-sm text-destructive">Out of stock</div>
          ) : stock <= 5 ? (
            <div className="mt-1 text-sm text-accent">Only {stock} left</div>
          ) : <p className="text-sm text-green-800">In stock</p>}

          <div className="mt-6">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Size</div>
            <div className="mt-2 flex gap-2">
              {product.variants.map((v) => {
                const isOOS = v.stock <= 0 || v.price_npr <= 0;
                return (
                  <button
                    key={v.weight}
                    onClick={() => { setWeight(v.weight); setQty(1); }}
                    aria-pressed={weight===v.weight} disabled={isOOS}
                    className={`relative rounded-md border flex-1 px-1 py-2 text-sm font-medium transition-colors disabled:opacity-40 ${
                      weight === v.weight ? "border-espresso bg-espresso text-cream" : "border-border hover:border-espresso/50"
                    }`}
                  >
                    {v.weight}<span className="block text-xs">{isOOS ? "Sold out" : formatNPR(v.price_npr)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Grind</div>
            <div className="mt-2 flex flex-wrap gap-2">{grinds.map(g=><button key={g} aria-pressed={g===grind} onClick={()=>setGrind(g)} className={"rounded-md border px-3 py-2.5 text-sm "+(g===grind?"border-espresso bg-espresso text-cream":"border-border")}>{g}</button>)}</div>
            <div className="mt-5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Quantity</div>
            <div className="mt-2 inline-flex items-center rounded-md border border-border">
              <button aria-label="Decrease quantity" disabled={qty<=1} onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3 py-2 hover:bg-secondary"><Minus className="h-4 w-4" /></button>
              <span className="w-10 text-center text-sm font-medium">{qty}</span>
              <button aria-label="Increase quantity" disabled={qty>=remaining} onClick={() => setQty((q) => Math.min(remaining, q + 1))} className="px-3 py-2 hover:bg-secondary"><Plus className="h-4 w-4" /></button>
            </div>
          </div>

          <Button size="lg" className="mt-6 w-full bg-espresso text-cream hover:bg-espresso/90" onClick={handleAdd} disabled={outOfStock || remaining<qty}>
            <ShoppingBag className="mr-2 h-4 w-4" /> {outOfStock ? "Out of stock" : remaining<qty ? "Check quantity in cart" : `Add to cart — ${formatNPR(price * qty)}`}
          </Button>

          <WatchList coffee={product}/>
          <div className="mt-3 flex flex-wrap justify-between gap-2 text-sm"><span>{product.dispatch_note || "Contact us to confirm dispatch timing."}</span><Link className="underline" to="/cart">View cart →</Link></div>
          <div className="mt-10 grid gap-6 border-t border-border/60 pt-8 sm:grid-cols-2">
            {product.roast && <DetailBlock title="Roast">{product.roast}</DetailBlock>}
            {product.process && <DetailBlock title="Process">{product.process}</DetailBlock>}
            {product.elevation_m && <DetailBlock title="Elevation">{product.elevation_m.toLocaleString()} m</DetailBlock>}
            {product.variety && <DetailBlock title="Variety">{product.variety}</DetailBlock>}
            {product.harvest_year && <DetailBlock title="Harvest year">{product.harvest_year}</DetailBlock>}
            {product.flavor_notes.length > 0 && <DetailBlock title="Flavor notes">{product.flavor_notes.join(" · ")}</DetailBlock>}
            {product.brew_recommendations.length > 0 && <DetailBlock title="Brew recommendations">{product.brew_recommendations.join(", ")}</DetailBlock>}
          </div>

          {product.description && <p className="mt-8 text-foreground/75">{product.description}</p>}
        </div>
      </section>

      {related.length > 0 && (
        <section className="container border-t border-border/60 py-16">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Pairs well with</div>
          <h2 className="mt-2 font-serif text-3xl text-espresso">You may also like</h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}

      <Footer />
      <WhatsAppFloat />
    </div>
  );
}

function DetailBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</div>
      <div className="mt-1 text-sm">{children}</div>
    </div>
  );
}
