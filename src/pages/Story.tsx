import { useQuery } from "@tanstack/react-query";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import WhatsAppFloat from "@/components/WhatsAppFloat";
import SEO from "@/components/SEO";
import { fetchGallery } from "@/lib/api";

export default function Story() {
  const { data: images = [] } = useQuery({ queryKey: ["gallery"], queryFn: fetchGallery });

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="Our Story — Artisan Coffee Roasting in Nepal"
        description="Small-batch coffee roasting at Masto in Hattiban, Lalitpur, Nepal."
        canonical="/story"
      />
      <Header />
      <section className="bg-beige/40 py-16 md:py-24">
        <div className="container max-w-3xl">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Our story</div>
          <h1 className="mt-2 font-serif text-4xl text-espresso md:text-5xl">Roasted with Tradition, Crafted for Taste</h1>
          <div className="mt-8 space-y-5 text-lg leading-relaxed text-foreground/80">
            <p>मष्टो / Masto is a small-batch coffee roastery in Hattiban, Lalitpur. We roast for people making a single cup at home and for café teams pulling espresso throughout the day.</p>
            <p>When we taste a coffee, we ask how it will be brewed. A pour-over lets us explore the finish as it cools. In espresso, we look at how sweetness and body carry through milk.</p>
          </div>
        </div>
      </section>

      <section className="container py-16">
        <img src="/masto-roastery.webp" className="mb-8 max-h-[32rem] w-full rounded-lg object-cover object-[50%_65%]" alt="Masto coffee bags and beans at the roastery" />
        <h2 className="font-serif text-3xl text-espresso">From the roastery</h2>
        <p className="mt-2 text-muted-foreground">A glimpse into our process and people.</p>
        {images.length === 0 ? (
          <p className="mt-10 text-sm text-muted-foreground">Photos coming soon.</p>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {images.map((img) => (
              <figure key={img.id} className="overflow-hidden rounded-xl border border-border/60 bg-card">
                <img
                  src={img.image_url}
                  alt={img.alt_text || img.caption || "Masto roastery"} onError={e=>{e.currentTarget.closest("figure")?.setAttribute("hidden","");}}
                  loading="lazy"
                  className="aspect-[4/3] w-full object-cover"
                />
                {img.caption && <figcaption className="p-3 text-sm text-muted-foreground">{img.caption}</figcaption>}
              </figure>
            ))}
          </div>
        )}
      </section>

      <Footer />
      <WhatsAppFloat />
    </div>
  );
}
