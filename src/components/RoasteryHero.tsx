import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import type { Settings } from "@/lib/api";

export default function RoasteryHero({ settings, preview=false }: { settings?: Partial<Settings>; preview?: boolean }) {
  const Title = preview ? "h2" : "h1";
  const shop = settings?.shop_label || "Shop Coffee";
  const business = settings?.business_label || "Coffee for Your Business";
  return <div className="hero-wrap">
    <section className="roastery-hero">
      <div className="hero-copy">
        <div className="hero-place"><span /> Hattiban, Lalitpur · Nepal</div>
        <Title>{settings?.headline || "Small batches.\nDistinct coffees."}</Title>
        <p>{settings?.supporting_text || "Explore Nepali single origins and espresso blends, roasted in Hattiban for home brewers and cafés."}</p>
        <div className="hero-links">
          {preview ? <><span>{shop}</span><span>{business}</span></> : <>
            <Link to="/shop">{shop}<ArrowUpRight size={17}/></Link>
            <Link to="/wholesale">{business}<ArrowUpRight size={16}/></Link>
          </>}
        </div>
      </div>
      <div className="hero-photo">
        <img src={settings?.hero_image || "/masto-roastery.webp"} alt="Masto Artisan Roastery" onError={e=>{e.currentTarget.src="/masto-roastery.webp";}} />
      </div>
    </section>
  </div>;
}
