import { shopEvent } from "@/lib/shopEvent";
import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEO from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { Textarea } from "@/components/ui/textarea";
import { useCart } from "@/context/CartContext";
import { useSettings } from "@/hooks/useSettings";
import { fetchActiveCoupon, formatNPR } from "@/lib/api";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";

const schema = z.object({
  name: z.string().trim().min(2, "Required").max(80),
  phone: z.string().trim().min(7, "Enter a valid phone").max(20),
  address: z.string().trim().max(300),
  delivery: z.enum(["delivery", "pickup"]),
  payment: z.enum(["cod", "bank"]),
  coupon: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(500).optional(),
}).refine(v => v.delivery === "pickup" || v.address.length >= 5, { path: ["address"], message: "Enter your delivery address" });
type FormValues = z.infer<typeof schema>;

export default function Checkout() {
  const { items, subtotal, productsById, invalid, failed, loading, purchased } = useCart();
  const { data: settings, isError: settingsFailed } = useSettings();
  const { user, loading: checkingUser } = useAuth();
  const qc = useQueryClient();
  const busy = useRef(false);
  const navigate = useNavigate();
  const [coupon, setCoupon] = useState<Awaited<ReturnType<typeof fetchActiveCoupon>>>(null);
  const discount = !coupon ? 0 : coupon.type === "percent" ? Math.round(subtotal * coupon.value / 100) : Math.min(subtotal, coupon.value);
  const [appliedCode, setAppliedCode] = useState<string | undefined>();
  const [couponMsg, setCouponMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { register, handleSubmit, watch, reset, setValue, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { delivery: "delivery", payment: "cod" },
  });

  // Autofill from most recent order for logged-in users
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("orders")
        .select("customer_name, customer_phone, customer_address")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (cancelled || !data) return;
      reset({
        name: data.customer_name ?? "",
        phone: data.customer_phone ?? "",
        address: data.customer_address ?? "",
        delivery: "delivery",
        payment: "cod",
      });
    })();
    return () => { cancelled = true; };
  }, [user, reset]);

  const delivery = watch("delivery");
  const payment = watch("payment");
  const couponCode = watch("coupon");

  const [zone,setZone] = useState("");
  const regional = settings?.outside_rate != null;
  const flat = regional && zone === "outside" ? settings!.outside_rate! : settings?.shipping_flat_rate ?? 200;
  const threshold = settings?.free_shipping_threshold ?? 5000;

  const shipping = useMemo(() => {
    if (delivery === "pickup" || subtotal === 0) return 0;
    return (subtotal - discount) >= threshold ? 0 : flat;
  }, [delivery, subtotal, discount, threshold, flat]);


  // If admin disabled Bank Transfer, force COD
  useEffect(() => {
    if (settings && settings.bank_transfer_enabled === false && payment === "bank") {
      setValue("payment", "cod");
    }
  }, [settings, payment, setValue]);

  const total = Math.max(0, subtotal - discount + shipping);


  const applyCoupon = async () => {
    setCouponMsg(null);
    if (!couponCode?.trim()) {
      setCoupon(null);
      setAppliedCode(undefined);
      return;
    }
    const c = await fetchActiveCoupon(couponCode).catch(() => null);
    if (!c || subtotal < (c.minimum_npr ?? 0)) {
      setCoupon(null);
      setAppliedCode(undefined);
      setCouponMsg(c ? "Minimum basket " + formatNPR(c.minimum_npr ?? 0) : "That coupon isn't valid.");
      return;
    }
    setCoupon(c);
    setAppliedCode(c.code);
  };

  const pending = "masto.checkout." + (user?.id ?? "guest");
  const [recovery, setRecovery] = useState<"checking" | "ready" | "error">("checking");
  useEffect(() => {
    if (checkingUser || busy.current) return;
    let active = true;
    async function recover() {
      const key = sessionStorage.getItem(pending);
      if (!key) { setRecovery("ready"); return; }
      const { data: id, error } = await supabase.rpc("checkout_result", { p_key: key });
      if (!active) return;
      if (error) { setRecovery("error"); return; }
      if (!id) { setRecovery("ready"); return; }
      if (!user) sessionStorage.setItem("masto.receipt." + id, key);
      const saved = sessionStorage.getItem(pending + ".lines");
      if (saved) purchased(JSON.parse(saved));
      sessionStorage.removeItem(pending);
      sessionStorage.removeItem(pending + ".lines");
      void supabase.functions.invoke("send-order-notification", { body: { orderId: id, key } }).catch(() => undefined);
      navigate("/order/" + id, { replace: true });
    }
    void recover().catch(() => { if (active) setRecovery("error"); });
    return () => { active = false; };
  }, [checkingUser, pending, purchased, navigate, user]);

  const counted=useRef(false);
  useEffect(()=>{
    if(!counted.current && recovery==="ready" && !loading && !failed && !invalid && items.length && settings){
      counted.current=true;
      shopEvent("checkout");
    }
  },[recovery,loading,failed,invalid,items.length,settings]);
  const onSubmit = async (v: FormValues) => {
    if (import.meta.env.VITE_SAMPLE_CATALOGUE === "true") return;
    if (busy.current || loading || checkingUser || failed || invalid || !items.length || !settings) return;
    if (regional && v.delivery === "delivery" && !zone) { toast({title:"Choose a delivery area"}); return; }
    busy.current = true;
    setSubmitting(true);

    try {
      const body = {
        ...v, ...(regional && v.delivery==="delivery" ? {zone} : {}), coupon: appliedCode ?? null, total,
        items: items.map(it => ({
          product_id: it.productId, weight: it.weight, grind: it.grind ?? "Whole beans", qty: it.qty,
          unit_price: productsById.get(it.productId)!.variants.find(x => x.weight === it.weight)!.price_npr,
        })),
      };
      const key = sessionStorage.getItem(pending) ?? crypto.randomUUID();
      sessionStorage.setItem(pending,key);
      sessionStorage.setItem(pending + ".lines",JSON.stringify(items));
      const { data: id, error } = await supabase.rpc("place_order", { p_key: key, p_order: body });
      if (error || !id) {
        if (error?.code === "P0001" && !error.message.includes("Checkout changed")) sessionStorage.removeItem(pending);
        throw error ?? new Error("No order reference returned");
      }
      if (!user) sessionStorage.setItem("masto.receipt." + id, key);
      purchased(items);
      sessionStorage.removeItem(pending);
      sessionStorage.removeItem(pending + ".lines");
      void qc.invalidateQueries({ queryKey: ["products"] });
      void qc.invalidateQueries({ queryKey: ["my-orders"] });
      void supabase.functions.invoke("send-order-notification", { body: { orderId: id, key } }).catch(() => undefined);
      navigate("/order/" + id + "?success=1", { replace: true });
    } catch (e) {
      const reason = e && typeof e === "object" && "message" in e ? String(e.message) : "Check your connection and retry.";
      toast({ title: "Unable to confirm order", description: reason, variant: "destructive" });
      void qc.invalidateQueries({ queryKey: ["products"] });
      if (sessionStorage.getItem(pending)) setRecovery("error");
      busy.current = false;
      setSubmitting(false);
    }
  };

  if (!submitting && recovery === "error") return <main className="container py-16"><p>Order status unknown. Check before submitting again. This tab needs session storage.</p><Button onClick={() => location.reload()}>Check order status</Button></main>;
  if (!submitting && (recovery === "checking" || loading || checkingUser || (!settings && !settingsFailed))) return <main className="container py-16">Checking your cart…</main>;
  if (!submitting && (failed || invalid || !items.length || settingsFailed)) return (
    <main className="container py-16"><p role="alert">{failed || settingsFailed ? "Could not verify stock or shipping." : "Please review your cart before checkout."}</p>
      <Button onClick={() => navigate("/cart")} className="mt-4">Review cart</Button></main>
  );

  return (
    <div className="min-h-screen bg-background">
      <SEO title="Checkout" description="Complete your Masto coffee order — Choose delivery or local pickup." canonical="/checkout" noindex />
      <Header />
      <section className="container py-12">
        <h1 className="font-serif text-4xl text-espresso">Checkout</h1>
        {!user && <p className="mt-2 text-sm text-muted-foreground">You can check out as a guest. Save the receipt shown after you order.</p>}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-8 grid gap-10 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-8">
            <Card title="Your details">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full name" error={errors.name?.message}>
                  <Input autoComplete="name" {...register("name")} />
                </Field>
                <Field label="Phone" error={errors.phone?.message}>
                  <Input type="tel" autoComplete="tel" inputMode="tel" {...register("phone")} />
                </Field>
              </div>
              <Field label={delivery === "pickup" ? "Address (optional)" : "Address"} error={errors.address?.message}>
                <Textarea rows={3} autoComplete="street-address" {...register("address")} placeholder="Street, area, city" />
              </Field>
            </Card>

            <Card title="Delivery">
              <div className="grid gap-3 sm:grid-cols-2">
                <Radio label={regional ? "Home delivery" : "Nationwide delivery"} sub={`${formatNPR(flat)} · free from ${formatNPR(threshold)} after discounts`} {...register("delivery")} value="delivery" />
                {regional && delivery === "delivery" && <label className="block text-sm">Delivery area
                  <select required className="mt-1 block w-full rounded border bg-background p-3" value={zone} onChange={e=>setZone(e.target.value)}>
                    <option value="">Select an area</option>
                    <option value="valley">Kathmandu Valley · {formatNPR(settings!.shipping_flat_rate)}</option>
                    <option value="outside">Outside Valley · {formatNPR(settings!.outside_rate!)}</option>
                  </select>
                </label>}
                <Radio label="Local pickup" sub={settings?.pickup_address ?? "Roastery pickup"} {...register("delivery")} value="pickup" />
              </div>
            </Card>

            <Card title="Payment">
              <div className="grid gap-3 sm:grid-cols-2">
                <Radio label={delivery === "pickup" ? "Cash at pickup" : "Cash on Delivery"} sub={delivery === "pickup" ? "Pay when you collect your coffee" : "Pay when your order arrives"} {...register("payment")} value="cod" />
                {settings?.bank_transfer_enabled !== false && (
                  <Radio label="Bank Transfer" sub="Manual transfer · pay after placing your order" {...register("payment")} value="bank" />
                )}
              </div>
              {payment === "bank" && settings?.bank_transfer_enabled !== false && settings?.bank_details && (
                <pre className="mt-4 whitespace-pre-wrap rounded-md bg-secondary p-4 text-xs text-secondary-foreground">{settings.bank_details}</pre>
              )}
            </Card>

            <Card title="Coupon (optional)">
              <div className="flex gap-2">
                <Input placeholder="e.g. WELCOME10" {...register("coupon")} />
                <Button type="button" variant="outline" onClick={applyCoupon}>Apply</Button>
              </div>
              {appliedCode && <p className="mt-2 text-xs text-accent">Applied: {appliedCode} (−{formatNPR(discount)})</p>}
              {couponMsg && !appliedCode && <p className="mt-2 text-xs text-destructive">{couponMsg}</p>}
            </Card>

            <Card title="Order notes (optional)">
              <Textarea rows={2} {...register("notes")} placeholder="Anything we should know?" />
            </Card>
          </div>

          <aside className="h-fit rounded-xl border border-border/60 bg-card p-6">
            <h2 className="font-serif text-xl text-espresso">Summary</h2>
            <ul className="mt-4 space-y-2 text-sm">
              {items.map((it) => {
                const p = productsById.get(it.productId);
                const variant = p?.variants.find((x) => x.weight === it.weight);
                if (!p || !variant) return null;
                return (
                  <li key={`${it.productId}-${it.weight}-${it.grind}`} className="flex justify-between gap-2">
                    <span className="text-muted-foreground">{p.name} <span className="text-xs">({it.weight} · {it.grind}) × {it.qty}</span></span>
                    <span>{formatNPR(variant.price_npr * it.qty)}</span>
                  </li>
                );
              })}
            </ul>
            <dl className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{formatNPR(subtotal)}</dd></div>
              {discount > 0 && <div className="flex justify-between text-accent"><dt>Discount</dt><dd>−{formatNPR(discount)}</dd></div>}
              <div className="flex justify-between"><dt className="text-muted-foreground">Shipping</dt><dd>{shipping === 0 ? "Free" : formatNPR(shipping)}</dd></div>
              <div className="flex justify-between border-t border-border pt-2 text-base font-medium"><dt>Total</dt><dd>{formatNPR(total)}</dd></div>
            </dl>
            <a href="/shop-info" target="_blank" rel="noopener" className="block text-sm underline underline-offset-4">Delivery, order help and privacy ↗</a>
            <Button type="submit" size="lg" className="mt-6 w-full bg-espresso text-cream hover:bg-espresso/90" disabled={import.meta.env.VITE_SAMPLE_CATALOGUE === "true" || submitting || invalid || loading || !!(appliedCode && couponCode?.trim().toUpperCase() !== appliedCode)}>
              {import.meta.env.VITE_SAMPLE_CATALOGUE === "true" ? "Orders paused for testing" : submitting ? "Placing…" : "Place order"}
            </Button>
            <p className="mt-3 text-center text-xs text-muted-foreground">{appliedCode && couponCode?.trim().toUpperCase() !== appliedCode ? "Press Apply to update or clear your coupon." : "Your receipt will appear here. WhatsApp is optional."}</p>
          </aside>
        </form>
      </section>
      <Footer />
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border/60 bg-card p-6">
      <h2 className="font-serif text-xl text-espresso">{title}</h2>
      <div className="mt-4 space-y-4">{children}</div>
    </div>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium">{label}<span className="mt-1 block">{children}</span></label>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}

const Radio = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { label: string; sub: string }>(({ label, sub, value, ...rest }, ref) => (
  <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-background p-4 has-[:checked]:border-espresso has-[:checked]:bg-secondary/40">
    <input ref={ref} type="radio" value={value} {...rest} className="mt-1 accent-espresso" />
    <div>
      <div className="text-sm font-medium">{label}</div>
      <div className="text-xs text-muted-foreground">{sub}</div>
    </div>
  </label>
));
Radio.displayName = "Radio";
