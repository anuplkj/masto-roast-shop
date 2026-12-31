import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEO from "@/components/SEO";
import { useSettings } from "@/hooks/useSettings";
import { formatNPR } from "@/lib/api";

export default function ShopInfo(){
  const {data:s,isError,refetch}=useSettings();
  return <div className="min-h-screen bg-background">
    <SEO title="Delivery, pickup and privacy" description="How Masto Coffee handles Nepal deliveries, Hattiban pickup, order questions and personal information." canonical="/shop-info"/>
    <Header/>
    <main className="container max-w-3xl py-12 leading-relaxed">
      <h1 className="font-serif text-4xl text-espresso">Ordering from Masto</h1>
      <nav aria-label="On this page" className="my-6 flex flex-wrap gap-5 text-sm underline underline-offset-4">
        <a href="#delivery">Delivery and pickup</a><a href="#contact">Order help</a><a href="#privacy">Privacy</a>
      </nav>
      <section id="delivery" className="scroll-mt-24 space-y-3 border-t py-7">
        <h2 className="font-serif text-2xl">Delivery and pickup</h2>
        {s?<><p>{s.outside_rate==null?"Nationwide delivery costs "+formatNPR(s.shipping_flat_rate)+".":"Delivery costs "+formatNPR(s.shipping_flat_rate)+" within Kathmandu Valley and "+formatNPR(s.outside_rate)+" outside the Valley."} Delivery is free when your subtotal after discounts reaches {formatNPR(s.free_shipping_threshold)}.</p>
          <p>Collect your order free of charge at {s.pickup_address || "our roastery in Hattiban, Lalitpur"}. Please confirm your pickup time with us before travelling.</p>
          <p>Pay in cash at delivery or pickup. {s.bank_transfer_enabled?"Manual bank transfer is also available at checkout.":""} The dispatch estimate on each coffee tells you when we expect to send it. Travel time depends on the destination.</p></>:isError?<button className="underline" onClick={()=>refetch()}>Delivery details unavailable. Try again</button>:<p>Loading delivery charges…</p>}
      </section>
      <section id="contact" className="scroll-mt-24 space-y-3 border-t py-7">
        <h2 className="font-serif text-2xl">Order help</h2>
        <p>For a delivery question, a change to an order or a problem with your coffee, please contact the roastery with your order reference.</p>
        {s?.contact_phone&&<a className="block underline" href={"tel:"+s.contact_phone}>{s.contact_phone}</a>}
        {s?.contact_email&&<a className="block break-all underline" href={"mailto:"+s.contact_email}>{s.contact_email}</a>}
      </section>
      <section id="privacy" className="scroll-mt-24 space-y-3 border-t py-7">
        <h2 className="font-serif text-2xl">Privacy</h2>
        <p>We use your name, phone, delivery details and order history to prepare orders, arrange delivery and answer questions. If you request samples or business pricing, we use your business details and preferred contact method to follow up.</p>
        <p>Vercel hosts this shop. Supabase handles account access and stores order and inquiry records. The shop uses browser storage for your cart, sign-in and checkout recovery. Guest receipts are available in the same tab for 24 hours.</p>
        <p>We use paid, fulfilled orders to review repeat purchases and coffee preferences. You can track sold-out bags in My Account. Remove a size there to stop tracking it. We show availability in your account without sending email.</p>
        <p>We count product views, additions to the cart and checkout starts by day. These counters contain no contact details or visitor identifiers. The shop skips these counters when your browser sends Do Not Track.</p>
        <p>If you choose WhatsApp, review the prepared message before sending it. For questions about your information or to request a correction or deletion, contact us above.</p>
      </section>
    </main>
    <Footer/>
  </div>
}
