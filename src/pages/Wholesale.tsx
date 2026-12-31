import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MessageCircle } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import WhatsAppFloat from "@/components/WhatsAppFloat";
import SEO from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSettings } from "@/hooks/useSettings";
import { supabase } from "@/integrations/supabase/client";
import { whatsappLink } from "@/lib/whatsapp";
import { toast } from "@/hooks/use-toast";

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  business: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(20),
  monthly_demand: z.string().trim().min(1).max(60),
  location: z.string().trim().min(2).max(120),
  business_type: z.string().min(1),
  preferred_contact: z.string().min(1),
  request_kind: z.string().min(1),
  notes: z.string().trim().max(500).optional(),
});
type FormValues = z.infer<typeof schema>;

export default function Wholesale() {
  const { data: settings } = useSettings();
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { register, handleSubmit, formState: { errors }, reset } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (v: FormValues) => {
    setSubmitting(true);
    try {
      const { error } = await supabase.from("wholesale_inquiries").insert({
        location:v.location, business_type:v.business_type, preferred_contact:v.preferred_contact, request_kind:v.request_kind, name: v.name, business: v.business, phone: v.phone,
        monthly_demand: v.monthly_demand, notes: v.notes || null,
      });
      if (error) throw error;
      setSubmitted(true);
      reset();
      toast({ title: "Inquiry sent", description: "Your request has reached Masto." });
    } catch (e: any) {
      toast({ title: "Could not send", description: e?.message ?? "Try again", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const wa = settings?.wholesale_whatsapp || settings?.whatsapp_number || "";

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="Wholesale Coffee Supplier in Nepal — Cafés & Restaurants"
        description="Reliable wholesale specialty coffee for cafés, restaurants & offices in Nepal. Request coffee samples and business pricing from Masto Artisan Roastery."
        canonical="/wholesale"
      />
      <Header />
      <section className="bg-espresso py-16 text-cream md:py-24">
        <div className="container">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-terracotta">Wholesale</div>
          <h1 className="mt-2 font-serif text-4xl md:text-5xl">Coffee for cafés, hotels & restaurants</h1>
          <p className="mt-5 max-w-2xl text-cream/75">
            Tell us how you serve coffee and how much you brew. Request a sample, business pricing or both.
          </p>
          {wa && (
            <Button asChild size="lg" className="mt-8 bg-terracotta text-cream hover:bg-terracotta/90">
              <a href={whatsappLink("Hi Masto, I'd like to discuss a wholesale order.", wa)} target="_blank" rel="noopener">
                <MessageCircle className="mr-2 h-4 w-4" /> Contact on WhatsApp
              </a>
            </Button>
          )}
        </div>
      </section>

      <section className="container grid gap-12 py-16 md:grid-cols-2">
        <div>
          <h2 className="font-serif text-3xl text-espresso">What you get</h2>
          <ul className="mt-6 space-y-4 text-foreground/80">
            <li><strong>Choose a sample.</strong> Tell us what you serve, from espresso to milk drinks or filter coffee.</li>
            <li><strong>Plan your supply.</strong> Share your location and monthly demand so we can discuss roasting and delivery.</li>
            <li><strong>Custom roasting.</strong> Ask us about a roast profile for your café. The minimum is 14 kg per profile.</li>
            <li><strong>Get a quote.</strong> Ask about available blends, single origins and pricing for your volume.</li>
          </ul>
        </div>
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 rounded-2xl border border-border/60 bg-card p-6 md:p-8">
          <h2 className="font-serif text-2xl text-espresso">Inquiry form</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label>Your name</Label>
              <Input {...register("name")} className="mt-1" />
              {errors.name && <p className="mt-1 text-xs text-destructive">{errors.name.message}</p>}
            </div>
            <div>
              <Label>Contact number</Label>
              <Input type="tel" {...register("phone")} className="mt-1" />
              {errors.phone && <p className="mt-1 text-xs text-destructive">{errors.phone.message}</p>}
            </div>
            <div>
              <Label>Business name</Label>
              <Input {...register("business")} className="mt-1" />
              {errors.business && <p className="mt-1 text-xs text-destructive">{errors.business.message}</p>}
            </div>
            <div>
              <Label>Estimated monthly demand</Label>
              <Input placeholder="e.g. 10kg / month" {...register("monthly_demand")} className="mt-1" />
              {errors.monthly_demand && <p className="mt-1 text-xs text-destructive">{errors.monthly_demand.message}</p>}
            </div>
            <label className="text-sm">Location<Input required placeholder="Area and city" {...register("location")}/>{errors.location && <span>Enter your area and city</span>}</label>
            <label className="text-sm">Business type<select className="block h-10 w-full rounded border bg-background px-2" required {...register("business_type")}><option value="">Choose…</option><option>Café</option><option>Hotel</option><option>Restaurant</option><option>Office</option><option>Other</option></select></label>
            <label className="text-sm">Preferred contact<select className="block h-10 w-full rounded border bg-background px-2" required {...register("preferred_contact")}><option value="">Choose…</option><option>Phone</option><option>WhatsApp</option></select></label>
            <label className="text-sm">Request<select className="block h-10 w-full rounded border bg-background px-2" required {...register("request_kind")}><option value="">Choose…</option><option>Pricing</option><option>Sample</option><option>Sample and pricing</option></select></label>
          </div>
          <div>
            <Label>Anything else? (optional)</Label>
            <Textarea rows={3} {...register("notes")} className="mt-1" />
          </div>
          <a href="/shop-info" target="_blank" rel="noopener" className="block text-sm underline underline-offset-4">Delivery, order help and privacy ↗</a>
            <Button type="submit" size="lg" disabled={submitting} className="bg-espresso text-cream hover:bg-espresso/90">
            {submitting ? "Sending…" : "Send inquiry"}
          </Button>
          {submitted && <p className="text-sm text-accent">Thanks — we'll be in touch shortly.</p>}
        </form>
      </section>

      <Footer />
      <WhatsAppFloat />
    </div>
  );
}
