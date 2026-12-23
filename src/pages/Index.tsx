import RoasteryHero from "@/components/RoasteryHero";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Coffee, Flame, Leaf, Phone, MessageCircle, MapPin, Mail, ArrowRight, Quote, Sprout, Mountain } from "lucide-react";
import { Button } from "@/components/ui/button";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductCard from "@/components/ProductCard";
import WhatsAppFloat from "@/components/WhatsAppFloat";
import SEO from "@/components/SEO";
import { fetchProducts, fetchTestimonials } from "@/lib/api";
import storyRoasting from "@/assets/story-roasting.jpg";
import { useSettings } from "@/hooks/useSettings";
import { whatsappLink } from "@/lib/whatsapp";

export default function Index() {
  const { data: settings } = useSettings();
  const { data: products = [] } = useQuery({ queryKey: ["products"], queryFn: fetchProducts });
  const { data: testimonials = [] } = useQuery({ queryKey: ["testimonials"], queryFn: fetchTestimonials });
  const featured = products.filter((p) => p.featured && p.active).slice(0, 6);
  const wa = settings?.whatsapp_number ?? "";

  const quotes = testimonials.filter((t) => t.kind === "testimonial");
  const logos = testimonials.filter((t) => t.kind === "logo" && t.logo_url);

  const orgJsonLd = {
    "@context": "https://schema.org",
    "@type": ["Organization", "LocalBusiness"],
    name: settings?.brand_name ?? "Masto Artisan Roastery",
    description: "Artisan specialty coffee roastery in Nepal. Small batches roasted in Hattiban, Lalitpur.",
    url: typeof window !== "undefined" ? window.location.origin : "",
    logo: settings?.logo_url ?? undefined,
    email: settings?.contact_email,
    telephone: settings?.contact_phone ?? undefined,
    address: settings?.pickup_address
      ? { "@type": "PostalAddress", streetAddress: settings.pickup_address, addressCountry: "NP" }
      : { "@type": "PostalAddress", addressCountry: "NP" },
    sameAs: [settings?.instagram_url, settings?.facebook_url].filter(Boolean),
  };

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="Artisan Coffee Roastery in Nepal — Specialty Himalayan Coffee"
        description="Specialty coffee roasted in Hattiban, Lalitpur. Compare single origins and blends for home, cafés and hotels."
        canonical="/"
        jsonLd={orgJsonLd}
      />
      <Header />

      <RoasteryHero settings={settings} />
      <section className="container py-12 md:py-16">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Featured</div>
            <h2 className="mt-2 font-serif text-4xl text-espresso">Featured coffees</h2>
          </div>
          <Link to="/shop" className="text-sm font-medium text-foreground/75 hover:text-accent">
            View all coffee →
          </Link>
        </div>
        <div className={"mt-10 grid gap-6 sm:grid-cols-2 " + (featured.length===2 ? "mx-auto max-w-4xl" : "lg:grid-cols-3")}>
          {featured.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
      </section>

      {/* Story snippet */}
      <section className="bg-beige/40 py-20">
        <div className="container grid gap-12 md:grid-cols-2 md:items-center">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Our story</div>
            <h2 className="mt-2 font-serif text-4xl text-espresso">Inside our roastery</h2>
            <p className="mt-5 text-foreground/75">
              We roast in small batches in Hattiban. For a café, we look for an espresso that stays balanced with milk. For a pour-over, we look for the flavours that make each lot distinct.
            </p>
            <Button asChild variant="outline" className="mt-6">
              <Link to="/story">Read our story <ArrowRight className="ml-2 h-4 w-4" /></Link>
            </Button>
          </div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-espresso">
            <img
              src={storyRoasting}
              alt="Freshly roasted coffee beans in the drum roaster"
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Value Propositions */}
      <section className="container py-20">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Why Masto</div>
          <h2 className="mt-2 font-serif text-4xl text-espresso">Coffee with a story behind every cup</h2>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {[
            { icon: Sprout, title: "Know your coffee", body: "Compare origin, process and roast level before choosing a bag." },
            { icon: Flame, title: "Choose your grind", body: "Order whole beans or select a grind for espresso, moka pot, pour-over or French press." },
            { icon: Mountain, title: "Visit Hattiban", body: "Choose local pickup and arrange a time to collect your coffee in Lalitpur." },
          ].map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-xl border border-border/60 bg-card p-7 shadow-card">
              <Icon className="h-8 w-8 text-accent" strokeWidth={1.5} />
              <h3 className="mt-5 font-serif text-xl text-espresso">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Social Proof */}
      {(quotes.length > 0 || logos.length > 0) && (
        <section className="bg-beige/30 py-20">
          <div className="container">
            <div className="mx-auto max-w-2xl text-center">
              <div className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Loved by</div>
              <h2 className="mt-2 font-serif text-4xl text-espresso">Trusted by drinkers & cafés</h2>
            </div>
            {quotes.length > 0 && (
              <div className="mt-12 grid gap-6 md:grid-cols-3">
                {quotes.slice(0, 3).map((t) => (
                  <figure key={t.id} className="rounded-xl border border-border/60 bg-card p-7 shadow-card">
                    <Quote className="h-6 w-6 text-accent/70" />
                    <blockquote className="mt-4 text-foreground/85">"{t.quote}"</blockquote>
                    <figcaption className="mt-4 text-sm">
                      <span className="font-medium text-espresso">{t.author}</span>
                      {t.role && <span className="text-muted-foreground"> · {t.role}</span>}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
            {logos.length > 0 && (
              <div className="mt-12">
                <div className="text-center text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">As served in</div>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-8 opacity-80">
                  {logos.map((l) => (
                    <img key={l.id} src={l.logo_url!} alt={l.author ?? "Partner cafe"} loading="lazy" className="h-10 w-auto object-contain grayscale transition hover:grayscale-0" />
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Wholesale CTA */}
      <section className="bg-espresso py-20 text-cream">
        <div className="container grid gap-8 md:grid-cols-2 md:items-center">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-terracotta">Wholesale</div>
            <h2 className="mt-2 font-serif text-4xl">For cafés & restaurants</h2>
            <p className="mt-5 text-cream/75">
              Looking for a reliable roaster for your shop? We supply specialty coffee to cafés across Nepal — ask us about espresso blends, sample bags and recurring orders.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 md:justify-end">
            <Button asChild size="lg" className="bg-terracotta text-cream hover:bg-terracotta/90">
              <Link to="/wholesale">Wholesale inquiries <ArrowRight className="ml-2 h-4 w-4" /></Link>
            </Button>
            {wa && (
              <Button asChild size="lg" variant="outline" className="border-cream/30 bg-transparent text-cream hover:bg-cream/10 hover:text-cream">
                <a href={whatsappLink("Hi Masto, I'd like to inquire about wholesale.", settings?.wholesale_whatsapp || wa)} target="_blank" rel="noopener">
                  <MessageCircle className="mr-2 h-4 w-4" /> WhatsApp us
                </a>
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Contact */}
      <section id="contact" className="container py-20">
        <div className="grid gap-10 md:grid-cols-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Contact</div>
            <h2 className="mt-2 font-serif text-4xl text-espresso">Come say hello</h2>
            <p className="mt-4 max-w-md text-foreground/75">
              Questions about a coffee, a brew method, or your order? Reach out — a real human will reply.
            </p>
          </div>
          <div className="grid gap-3">
            {settings?.contact_phone && (
              <a href={`tel:${settings.contact_phone}`} className="flex items-center gap-3 rounded-lg border border-border/60 bg-card p-4 hover:shadow-card">
                <Phone className="h-5 w-5 text-accent" />
                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground">Phone</div>
                  <div className="font-medium">{settings.contact_phone}</div>
                </div>
              </a>
            )}
            {wa && (
              <a href={whatsappLink("Hi Masto, I have a question.", wa)} target="_blank" rel="noopener" className="flex items-center gap-3 rounded-lg border border-border/60 bg-card p-4 hover:shadow-card">
                <MessageCircle className="h-5 w-5 text-accent" />
                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground">WhatsApp</div>
                  <div className="font-medium">Chat with us</div>
                </div>
              </a>
            )}
            {settings?.contact_email && (
              <a href={`mailto:${settings.contact_email}`} className="flex items-center gap-3 rounded-lg border border-border/60 bg-card p-4 hover:shadow-card">
                <Mail className="h-5 w-5 text-accent" />
                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground">Email</div>
                  <div className="font-medium">{settings.contact_email}</div>
                </div>
              </a>
            )}
            {settings?.pickup_address && (
              <div className="flex items-center gap-3 rounded-lg border border-border/60 bg-card p-4">
                <MapPin className="h-5 w-5 text-accent" />
                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground">Roastery</div>
                  <div className="font-medium">{settings.pickup_address}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <Footer />
      <WhatsAppFloat />
    </div>
  );
}
