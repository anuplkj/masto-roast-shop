import Customers from "@/components/Customers";
import Reports from "@/components/Reports";
import Inventory from "@/components/Inventory";
import { area, label, method, printSlip, stage } from "@/lib/fulfilment";
import { productErrors } from "@/lib/catalogueChecks";
import BlogEditor from "@/components/BlogEditor";
import type { Json, Tables } from "@/integrations/supabase/types";
import RoasteryHero from "@/components/RoasteryHero";
import ProductImage from "@/components/ProductImage";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, Plus, Trash2, Upload } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useRequireAdmin } from "@/hooks/useRequireAdmin";
import { fetchProducts, fetchAdminSettings, fetchGallery, formatNPR, WEIGHTS, type Product, type Settings, type Weight } from "@/lib/api";
import { uploadImage, deleteImage } from "@/lib/upload";
import { toast } from "@/hooks/use-toast";

export default function Admin() {
  const { signOut } = useAuth();
  const cache = useQueryClient();
  const navigate = useNavigate();
  const { ready, loading } = useRequireAdmin();

  if (loading || !ready) {
    return <div className="flex min-h-screen items-center justify-center bg-cream">Loading…</div>;
  }

  const logout = async () => { await signOut(); cache.clear(); navigate("/admin/login"); };

  return (
    <div className="admin-shell min-h-screen bg-cream">
      <header className="border-b border-border bg-background">
        <div className="container flex h-16 items-center justify-between">
          <span className="font-serif text-xl text-espresso">Masto Admin</span>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm"><Link to="/">View site</Link></Button>
            <Button onClick={logout} variant="outline" size="sm"><LogOut className="mr-2 h-4 w-4" /> Sign out</Button>
          </div>
        </div>
      </header>

      <main className="container py-10">
        <Tabs defaultValue="orders">
          <TabsList className="h-auto flex-wrap justify-start gap-1">
            <TabsTrigger value="orders">Orders</TabsTrigger>
            <TabsTrigger value="customers">Customers</TabsTrigger>
            <TabsTrigger value="reports">Reports</TabsTrigger>
            <TabsTrigger value="inquiries">Wholesale</TabsTrigger>
            <TabsTrigger value="products">Products</TabsTrigger>
            <TabsTrigger value="inventory">Inventory</TabsTrigger>
            <TabsTrigger value="gallery">Gallery</TabsTrigger>
            <TabsTrigger value="testimonials">Testimonials</TabsTrigger>
            <TabsTrigger value="branding">Branding</TabsTrigger>
            <TabsTrigger value="coupons">Coupons</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
            <TabsTrigger value="blog">Blog</TabsTrigger>
          </TabsList>
          <TabsContent value="customers" className="mt-6"><Customers /></TabsContent>
          <TabsContent value="reports" className="mt-6"><Reports /></TabsContent>
          <TabsContent value="blog" className="mt-6"><BlogEditor /></TabsContent>
          <TabsContent value="orders" className="mt-6"><OrdersTab /></TabsContent>
          <TabsContent value="inquiries" className="mt-6"><InquiriesTab /></TabsContent>
          <TabsContent value="products" className="mt-6"><ProductsTab /></TabsContent>
          <TabsContent value="inventory" className="mt-6"><Inventory /></TabsContent>
          <TabsContent value="gallery" className="mt-6"><GalleryTab /></TabsContent>
          <TabsContent value="testimonials" className="mt-6"><TestimonialsTab /></TabsContent>
          <TabsContent value="branding" className="mt-6"><BrandingTab /></TabsContent>
          <TabsContent value="coupons" className="mt-6"><CouponsTab /></TabsContent>
          <TabsContent value="settings" className="mt-6"><SettingsTab /></TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

// ============ ORDERS ============
function OrdersTab() {
  const qc = useQueryClient();
  const [term,setTerm]=useState("");
  const [status,setFilter]=useState("");
  const [day,setDay]=useState("");
  const [page,setPage]=useState(0);
  type Queue = { fresh:number; total:number; rows:(Tables<"orders"> & { items: Tables<"order_items">[]; notification?: {state:string; attempts:number; detail:string|null} })[] };
  const { data: queue, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-orders",term,status,day,page], gcTime: 0, refetchInterval: 15000, refetchOnReconnect: "always",
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_queue",{search_term:term,status_filter:status,day_filter:day,page_number:page});
      if(error) throw error;
      return data as unknown as Queue;
    },
  });
  const orders = queue?.rows ?? [];

  useEffect(() => {
    const channel = supabase
      .channel("admin-orders-rt")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, (payload) => {
        qc.invalidateQueries({ queryKey: ["admin-orders"] });
        if (payload.eventType === "INSERT") {
          toast({ title: "New order received", description: `From ${(payload.new as any).customer_name}` });
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "order_items" }, () => {
        qc.invalidateQueries({ queryKey: ["admin-orders"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "order_notifications" }, () => { void refetch(); })
      .subscribe(status => { if (status === "SUBSCRIBED") void refetch(); });
    return () => { supabase.removeChannel(channel); };
  }, [qc, refetch]);

  const progress = async (o: Tables<"orders">, patch: Pick<Partial<Tables<"orders">>, "status" | "payment_state" | "packing_stage">) => {
    if (patch.status === "cancelled" && !window.confirm("Cancel this order and restore the bags to stock? Check any returned goods first. Refunds must be handled separately.")) return;
    if (patch.status === "fulfilled" && !window.confirm("Complete this order? This locks fulfilment and leaves payment unchanged.")) return;
    if (patch.payment_state === "paid" && !window.confirm("Have you verified receipt of " + formatNPR(o.total) + "?")) return;
    if (patch.payment_state === "refunded" && !window.confirm("Record an already completed refund? This does not transfer funds.")) return;
    let request = supabase.from("orders").update(patch).eq("id",o.id).eq("status",o.status).eq("payment_state",o.payment_state);
    request = o.packing_stage ? request.eq("packing_stage",o.packing_stage) : request.is("packing_stage",null);
    const {error} = await request.select("id").single();
    if (error) toast({title:"Order unchanged. Review the latest status.",description:error.message,variant:"destructive"});
    void qc.invalidateQueries({ queryKey: ["products"] });
    void qc.invalidateQueries({ queryKey: ["admin-products"] });
    qc.invalidateQueries({ queryKey: ["admin-orders"] });
  };

  async function retryNotice(orderId: string) {
    const { error } = await supabase.functions.invoke("send-order-notification", { body: { orderId } });
    if (error) toast({ title: "Email not sent. Check notification settings.", variant: "destructive" });
    void refetch();
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4">
        <label className="min-w-44 flex-1 text-sm">Search orders<Input type="search" placeholder="Reference, name or phone" value={term} onChange={e=>{setTerm(e.target.value);setPage(0)}} /></label>
        <label className="text-sm">Nepal date<Input type="date" value={day} onChange={e=>{setDay(e.target.value);setPage(0)}} /></label>
        <label className="text-sm">Status<select className="block h-10 rounded-md border bg-background px-3" value={status} onChange={e=>{setFilter(e.target.value);setPage(0)}}><option value="">All statuses</option>{["new","confirmed","packing","ready_for_pickup","dispatched","fulfilled","cancelled","payment:unverified","payment:unpaid","payment:pending_verification","payment:paid","payment:refunded"].map(v=><option key={v} value={v}>{label(v.replace("payment:", "Payment · "))}</option>)}</select></label>
        <Button variant="outline" onClick={()=>{setTerm("");setDay("");setFilter("");setPage(0)}}>Clear</Button>
      </div>
      {isError ? <Button onClick={()=>refetch()}>Orders unavailable. Retry</Button> : isLoading ? <p>Loading orders…</p> :
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span role="status">{queue?.fresh} new overall · {queue?.total} matches</span>
          <div className="flex items-center gap-2"><Button size="sm" variant="outline" disabled={!page} onClick={()=>setPage(page-1)}>Previous</Button>{page+1}<Button size="sm" variant="outline" disabled={(page+1)*15 >= (queue?.total??0)} onClick={()=>setPage(page+1)}>Next</Button></div>
        </div>}
      {!isLoading && !isError && !orders.length && <p>{term||day||status?"No matching orders.":"No orders yet."}</p>}
      {orders.map((o) => (
        <details key={o.id} className="rounded-lg border border-border bg-background p-4">
          <summary className="flex flex-wrap cursor-pointer items-center justify-between gap-4">
            <div>
              <div className="font-mono text-sm">{o.id.slice(0, 8).toUpperCase()}</div>
              <div className="text-xs text-muted-foreground">{new Date(o.created_at).toLocaleString()} · {o.customer_name}</div>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-medium">{formatNPR(o.total)}</span>
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium">{stage(o)} · {label(o.payment_state)}</span>
            </div>
          </summary>
          <div className="mt-4 grid gap-4 border-t border-border pt-4 md:grid-cols-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Customer</div>
              <div className="mt-1 text-sm">{o.customer_name}</div>
              <div className="text-sm">{o.customer_phone}</div>
              <div className="text-sm text-muted-foreground">{o.customer_address}</div>
              <div className="mt-3 text-xs text-muted-foreground">
                {area(o)} · {method(o)}
                <p>Delivery {formatNPR(o.shipping)} · Discount {formatNPR(o.discount)}</p>
              </div>
              {o.notes && <div className="mt-2 text-xs italic text-muted-foreground">"{o.notes}"</div>}
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Items</div>
              <ul className="mt-1 space-y-1 text-sm">
                {(o.items ?? []).map((it) => (
                  <li key={it.id} className="flex justify-between gap-2">
                    <span>{it.product_name} ({it.weight} · {it.grind}) × {it.qty}</span>
                    <span>{formatNPR(it.unit_price * it.qty)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <label className="mt-4 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!o.exclude_reports} onChange={async e=>{
              const {error}=await supabase.from("orders").update({exclude_reports:e.target.checked}).eq("id",o.id).select("id").single();
              if(error) toast({title:"Report setting unchanged",description:error.message,variant:"destructive"});
              void refetch();
              void qc.invalidateQueries({queryKey:["shop-report"]});
            }}/> Exclude test order from reports
          </label>
          {o.notification && <div className="mt-3 text-sm">
            Admin email · {o.notification.state} · {o.notification.attempts} attempts {o.notification.detail}
            {o.notification.state !== "accepted" && o.status !== "cancelled" && <Button className="ml-3" size="sm" variant="outline" onClick={() => retryNotice(o.id)}>Retry email</Button>}
          </div>}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <strong className="text-sm">{stage(o)}</strong>
            {o.status==="new" && <Button onClick={()=>progress(o,{status:"confirmed"})}>Confirm</Button>}
            {o.status==="confirmed" && !o.packing_stage && <Button onClick={()=>progress(o,{packing_stage:"packing"})}>Start packing</Button>}
            {o.packing_stage==="packing" && <Button onClick={()=>progress(o,{packing_stage:o.delivery==="pickup"?"ready_for_pickup":"dispatched"})}>{o.delivery==="pickup"?"Ready for pickup":"Mark dispatched"}</Button>}
            {["ready_for_pickup","dispatched"].includes(o.packing_stage ?? "") && <Button onClick={()=>progress(o,{status:"fulfilled"})}>Mark fulfilled</Button>}
            {["new","confirmed"].includes(o.status) && <Button variant="outline" onClick={()=>progress(o,{status:"cancelled"})}>Cancel order</Button>}
            <Button variant="outline" onClick={()=>{if(!printSlip(o)) toast({title:"Allow pop-ups to print the packing slip"})}}>Print packing slip</Button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <strong className="text-sm">Payment · {label(o.payment_state)}</strong>
            {(o.payment_state==="paid" ? ["refunded"] : o.payment_state==="refunded" ? [] :
              o.status==="cancelled" ? (o.payment_state==="unverified"?["unpaid","paid"]:["unpaid"]) :
              ["unpaid","pending_verification","paid"]).filter(v=>v!==o.payment_state).map(v=>
                <Button size="sm" variant="outline" key={v} onClick={()=>progress(o,{payment_state:v})}>{label(v)}</Button>)}
            {o.status==="cancelled" && o.payment_state==="paid" && <span role="alert">Review refund before closing.</span>}
          </div>
        </details>
      ))}
    </div>
  );
}

// ============ INQUIRIES ============
function InquiriesTab() {
  const [find,setFind]=useState("");
  const [dueOnly,setDueOnly]=useState(false);
  const [stageFilter,setStageFilter]=useState("");
  const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kathmandu"}).format(new Date());
  const qc = useQueryClient();
  const { data: inquiries = [], isError, isLoading, refetch } = useQuery({
    queryKey: ["admin-inquiries"], gcTime: 0, refetchInterval: 20000,
    queryFn: async () => {
      const { data,error } = await supabase.from("wholesale_inquiries").select("*").order("created_at", { ascending: false });
      if(error) throw error;
      return data ?? [];
    },
  });

  const setStatus = async (id: string, status: "new" | "contacted" | "closed") => {
    const {error}=await supabase.from("wholesale_inquiries").update({ status }).eq("id", id).select("id").single();
    if(error) toast({title:"Status unchanged",description:error.message,variant:"destructive"});
    qc.invalidateQueries({ queryKey: ["admin-inquiries"] });
  };

  if (isLoading) return <p>Loading inquiries…</p>;
  if (isError) return <Button onClick={()=>refetch()}>Inquiries unavailable. Retry</Button>;
  if (inquiries.length === 0) return <p className="text-muted-foreground">No wholesale inquiries yet.</p>;

  const groups=new Map<string,typeof inquiries>();
  for(const x of inquiries){
    const key=x.lead_id||x.id;
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key)!.push(x);
  }
  const visible=Array.from(groups.entries()).filter(([key,list])=>{
    const lead=list.find(x=>x.id===key)??list[list.length-1];
    return (!stageFilter||lead.stage===stageFilter) && (!dueOnly|| (lead.status!=="closed"&&lead.follow_up&&lead.follow_up<=today)) &&
      list.some(x=>[x.business,x.name,x.phone,x.owner_name,x.location].join(" ").toLowerCase().includes(find.trim().toLowerCase()));
  });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Input className="max-w-xs" placeholder="Business, owner, phone or location" aria-label="Find wholesale business" value={find} onChange={e=>setFind(e.target.value)}/>
        <select className="rounded-md border bg-background p-2" aria-label="Filter by lead stage" value={stageFilter} onChange={e=>setStageFilter(e.target.value)}>
          <option value="">All stages</option>{["Inquiry","Sample","Tasting","Quote","First order","Repeat order"].map(s=><option key={s}>{s}</option>)}
        </select>
        <label><input type="checkbox" checked={dueOnly} onChange={e=>setDueOnly(e.target.checked)}/> Due or overdue</label>
        <span role="status">{visible.length} of {groups.size} businesses</span>
      </div>
      {visible.map(([key,history]) => {

        const i = history.find(x=>x.id===key) ?? history[history.length-1];
        const last = history[0];
        return (
        <div key={i.id} className="rounded-lg border border-border bg-background p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-serif text-lg">{i.business}</div>
              {i.follow_up && i.follow_up<=today && i.status!=="closed" && <strong className="text-sm text-amber-800">Follow-up due · {i.follow_up}</strong>}
              <div className="text-sm text-muted-foreground">{last.name} · {last.phone} · {last.preferred_contact}
              </div><div className="text-sm">{last.business_type} · {last.location} · {last.request_kind}</div>
              <div className="mt-2 text-sm"><span className="text-muted-foreground">Monthly:</span> {last.monthly_demand}</div>
              {last.notes && <div className="mt-2 text-xs italic text-muted-foreground">"{last.notes}"</div>}
              <div className="mt-2 text-xs text-muted-foreground">{new Date(i.created_at).toLocaleString()}</div>
            </div>
            <div className="flex flex-col gap-2">
              {(["new", "contacted", "closed"] as const).map((s) => (
                <Button key={s} size="sm" variant={i.status === s ? "default" : "outline"} onClick={() => setStatus(i.id, s)}>{s}</Button>
              ))}
            </div>
          </div>
          <details className="mt-3 text-sm"><summary className="cursor-pointer">{history.length} requests · Original reference {key.slice(0,8).toUpperCase()}</summary>
          {history.map(x=><p key={x.id} className="mt-2 border-t pt-2">{new Date(x.created_at).toLocaleString()} · {x.name} · {x.phone} · {x.preferred_contact} · {x.request_kind} · {x.monthly_demand} · {x.notes}<small className="block break-all">{x.id}</small></p>)}</details>
          <form key={[i.owner_name,i.follow_up,i.sample_status,i.stage,i.outcome,i.recurring_kg].join("|")} className="mt-4 grid gap-3 text-sm md:grid-cols-4" onSubmit={async e=>{
            e.preventDefault();
            const values = new FormData(e.currentTarget);
            const {error}=await supabase.from("wholesale_inquiries").update({recurring_kg:values.get("kg")===""?null:Number(values.get("kg")),stage:String(values.get("stage")),owner_name:String(values.get("owner")),follow_up:String(values.get("date"))||null,sample_status:String(values.get("sample")),outcome:String(values.get("outcome"))}).eq("id",i.id);
            toast({title:error?error.message:"Follow-up saved"});
            void qc.invalidateQueries({queryKey:["admin-inquiries"]});
          }}>
            <label>Owner<Input name="owner" defaultValue={i.owner_name??""}/></label>
            <label>Next follow-up<Input type="date" name="date" defaultValue={i.follow_up??""}/></label>
            <label>Sample<select name="sample" className="block h-10 w-full rounded-md border px-2" defaultValue={i.sample_status??"Not requested"}>{["Not requested","Requested","Sent","Tasted"].map(v=><option key={v}>{v}</option>)}</select></label>
            <label>Lead stage<select name="stage" defaultValue={i.stage} className="block h-10 w-full rounded border px-2">{["Inquiry","Sample","Tasting","Quote","First order","Repeat order"].map(s=><option key={s}>{s}</option>)}</select></label>
            <label>Confirmed recurring kg/month<Input name="kg" type="number" min="0" max="9999999.99" step="0.01" defaultValue={i.recurring_kg??""}/></label>
            <label>Outcome<Input name="outcome" defaultValue={i.outcome??""}/></label>
            <Button type="submit">Save follow-up</Button>
          </form>
        </div>
      );})}
    </div>
  );
}

// ============ PRODUCTS ============
function ProductsTab() {
  const qc = useQueryClient();
  const { data: products = [] } = useQuery({ queryKey: ["admin-products"], queryFn: fetchProducts });
  const [creating, setCreating] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setCreating(true)} className="bg-espresso text-cream hover:bg-espresso/90">
          <Plus className="mr-2 h-4 w-4" /> Add product
        </Button>
      </div>
      {creating && <NewProductForm onDone={() => { setCreating(false); qc.invalidateQueries({ queryKey: ["admin-products"] }); qc.invalidateQueries({ queryKey: ["products"] }); }} />}
      <div className="space-y-3">
        {products.map((p) => (
          <ProductRow key={p.id} product={p} onChange={() => { qc.invalidateQueries({queryKey:["product"]}); qc.invalidateQueries({ queryKey: ["admin-products"] }); qc.invalidateQueries({ queryKey: ["products"] }); }} />
        ))}
      </div>
    </div>
  );
}

function NewProductForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [shortNote, setShortNote] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!name || !slug) { toast({ title: "Name and slug required" }); return; }
    setSaving(true);
    try {
      const {error}=await supabase.rpc("save_catalogue",{p_product:{name,slug:slug.trim().toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""),short_note:shortNote||null}});
      if(error) throw error;
      toast({ title: "Hidden draft created",description:"Enter prices, stock and coffee details before publishing." });

      onDone();
    } catch (e: any) {
      toast({ title: "Failed", description: e?.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  return (
    <div className="rounded-lg border border-dashed border-border bg-background p-4">
      <h3 className="font-serif text-lg">New product</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div><Label>Name</Label><Input value={name} onChange={(e) => { setName(e.target.value); if (!slug) setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-")); }} /></div>
        <div><Label>Slug (URL)</Label><Input value={slug} onChange={(e) => setSlug(e.target.value)} /></div>
        <div className="sm:col-span-2"><Label>Short note</Label><Input value={shortNote} onChange={(e) => setShortNote(e.target.value)} /></div>
      </div>
      <div className="mt-4 flex gap-2">
        <Button onClick={save} disabled={saving} className="bg-espresso text-cream hover:bg-espresso/90">Create</Button>
        <Button variant="outline" onClick={onDone}>Cancel</Button>
      </div>
    </div>
  );
}

function ProductRow({ product, onChange }: { product: Product; onChange: () => void }) {
  const [p, setP] = useState(product);
  useEffect(() => setP(product), [product]);

  const update = (patch: Partial<Product>) => setP(current => ({ ...current, ...patch }));

  const [preview,setPreview]=useState(false);
  const [saving,setSaving]=useState(false);
  const [checked, setChecked] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [stockReason,setStockReason]=useState("");
  const changedStock=p.variants.some(v=>v.stock!==product.variants.find(old=>old.id===v.id)?.stock);
  const errors = productErrors(p);
  if(changedStock&&!stockReason.trim()) errors.stock_reason="Add a reason for this stock correction.";
  const field = (key: string, label: string) => ({
    id: p.id + "-" + key,
    "aria-label": label,
    "aria-invalid": Boolean(checked && errors[key]),
    "aria-describedby": checked && errors[key] ? p.id + "-" + key + "-error" : undefined,
  });
  const hint = (key: string) => checked && errors[key] && (
    <span className="mt-1 block text-sm text-destructive" id={p.id + "-" + key + "-error"}>{errors[key]}</span>
  );
  const save = async () => {
    setChecked(true);
    const first = Object.keys(errors)[0];
    if (first) {
      const input = document.getElementById(p.id + "-" + first);
      input?.focus();
      input?.scrollIntoView({block: "center"});
      return;
    }
    setSaving(true);
    const {error}=await supabase.rpc("save_catalogue",{p_product:{...p,stock_reason:stockReason.trim()} as unknown as Json,p_before:product as unknown as Json});
    setSaving(false);
    if(error){toast({title:"No changes saved",description:error.message,variant:"destructive"});return;}
    setChecked(false);
    setStockReason("");
    toast({title:p.active?"Published":"Saved privately"});
    onChange();
  };

  const remove = async () => {

    const { error } = await supabase.from("products").delete().eq("id", p.id);
    if (error) { toast({ title: "Delete failed", description: error.message, variant: "destructive" }); return; }
    if(product.image_url) await deleteImage("product-images",product.image_url).catch(()=>{});
    toast({ title: "Deleted" });
    onChange();
  };

  const onUpload = async (file: File) => {
    setUploading(true);
    try {
      const url = await uploadImage("product-images",file,p.id);
      update({image_url:url});
      toast({title:"Photo ready. Save changes to publish."});

    } catch (e: any) {
      toast({ title: "Upload failed", description: e?.message, variant: "destructive" });
    } finally { setUploading(false); }
  };

  return (
    <details className="rounded-lg border border-border bg-background p-4">
      <summary className="flex cursor-pointer items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {p.image_url && <img src={p.image_url} className="h-10 w-10 rounded object-cover" alt="" />}
          <div>
            <div className="font-serif text-lg">{p.name}</div>
            <div className="text-xs text-muted-foreground">{p.roast ?? "—"} · {p.process ?? "—"}</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">Stock: {p.variants.reduce((a, v) => a + v.stock, 0)}</span>
          <span className={`text-xs ${p.active ? "text-accent" : "text-muted-foreground"}`}>{p.active ? "Active" : p.archived ? "Archived" : "Draft"}</span>
            {p.variants.some(v=>v.stock<=(v.low_stock_at??5)) && <span className="text-sm text-amber-800">Low stock · {p.variants.filter(v=>v.stock<=(v.low_stock_at??5)).map(v=>v.weight).join(", ")}</span>}
        </div>
      </summary>
      <div className="mt-4 grid gap-4 border-t border-border pt-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <Label>Image</Label>
          <div className="mt-1 flex items-center gap-3">
            {p.image_url ? <img src={p.image_url} className="h-20 w-20 rounded object-cover" alt="" /> : <div className="h-20 w-20 rounded bg-secondary" />}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm hover:bg-secondary">
              <Upload className="h-4 w-4" /> {uploading ? "Uploading…" : "Upload"}
              <input disabled={uploading} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && onUpload(e.target.files[0])} />
            </label>
            {p.image_url && <Button variant="outline" onClick={()=>update({image_url:null})}>Remove from draft</Button>}
          </div>
        </div>
        <div><Label>Name</Label><Input {...field("name", "Name")} value={p.name} onChange={(e) => update({ name: e.target.value })} className="mt-1 aria-[invalid=true]:border-destructive" />{hint("name")}</div>
        <div><Label>Slug</Label><Input {...field("slug", "Slug")} value={p.slug} onChange={(e) => update({ slug: e.target.value })} className="mt-1 aria-[invalid=true]:border-destructive" />{hint("slug")}</div>
        <div><Label>Roast</Label><Input {...field("roast", "Roast")} value={p.roast ?? ""} onChange={(e) => update({ roast: e.target.value })} className="mt-1 aria-[invalid=true]:border-destructive" />{hint("roast")}</div>
        <div><Label>Process</Label><Input value={p.process ?? ""} onChange={(e) => update({ process: e.target.value })} className="mt-1" /></div>
        <div><Label>Origin</Label><Input {...field("origin", "Origin")} value={p.origin ?? ""} onChange={(e) => update({ origin: e.target.value })} className="mt-1 aria-[invalid=true]:border-destructive" />{hint("origin")}</div>
        <div><Label>Short note</Label><Input value={p.short_note ?? ""} onChange={(e) => update({ short_note: e.target.value })} className="mt-1" /></div>
        <label className="text-sm">Dispatch estimate<Input {...field("dispatch_note", "Dispatch estimate")} className="mt-1 aria-[invalid=true]:border-destructive" placeholder="Enter confirmed timing" value={p.dispatch_note??""} onChange={e=>update({dispatch_note:e.target.value})} />{hint("dispatch_note")}</label>
        <div className="md:col-span-2"><Label>Description</Label><Textarea rows={3} value={p.description ?? ""} onChange={(e) => update({ description: e.target.value })} className="mt-1" /></div>
        <div className="md:col-span-2"><Label>SEO description (meta tag, ~155 chars)</Label><Textarea rows={2} maxLength={200} value={p.seo_description ?? ""} onChange={(e) => update({ seo_description: e.target.value })} className="mt-1" /></div>
        <div><Label>Elevation (m)</Label><Input type="number" value={p.elevation_m ?? ""} onChange={(e) => update({ elevation_m: e.target.value ? Number(e.target.value) : null })} className="mt-1" /></div>
        <div><Label>Variety</Label><Input placeholder="e.g. Caturra, SL28" value={p.variety ?? ""} onChange={(e) => update({ variety: e.target.value })} className="mt-1" /></div>
        <div><Label>Harvest year</Label><Input type="number" value={p.harvest_year ?? ""} onChange={(e) => update({ harvest_year: e.target.value ? Number(e.target.value) : null })} className="mt-1" /></div>
        <div className="md:col-span-2"><Label>Flavor notes (comma separated)</Label><Input {...field("flavor_notes", "Flavor notes")} key={product.updated_at} defaultValue={p.flavor_notes.join(", ")} onChange={(e) => update({ flavor_notes: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} className="mt-1 aria-[invalid=true]:border-destructive" />{hint("flavor_notes")}</div>
        <div className="md:col-span-2"><Label>Brew recommendations (comma separated)</Label><Input {...field("brew_recommendations", "Brew recommendations")} key={product.updated_at} defaultValue={p.brew_recommendations.join(", ")} onChange={(e) => update({ brew_recommendations: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} className="mt-1 aria-[invalid=true]:border-destructive" />{hint("brew_recommendations")}</div>
        {WEIGHTS.map((w) => {
          const v = p.variants.find((x) => x.weight === w);
          if (!v) return null;
          return (
            <div key={w} className="grid grid-cols-2 gap-3">
              <div><Label>{w} price (Rs.)</Label><Input {...field(w + "-price", w + " price")} type="number" value={v.price_npr} onChange={(e) => update({ variants: p.variants.map((x) => x.weight === w ? { ...x, price_npr: Number(e.target.value) || 0 } : x) })} className="mt-1 aria-[invalid=true]:border-destructive" />{hint(w + "-price")}</div>
              <div><Label>{w} stock</Label><Input {...field(w + "-stock", w + " stock")} type="number" value={v.stock} onChange={(e) => update({ variants: p.variants.map((x) => x.weight === w ? { ...x, stock: Number(e.target.value) || 0 } : x) })} className="mt-1 aria-[invalid=true]:border-destructive" />{hint(w + "-stock")}</div>
            </div>
          );
        })}
        <div className="flex flex-wrap items-center gap-4 md:col-span-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={p.archived} checked={p.active} onChange={(e) => update({ active: e.target.checked })} className="accent-espresso" /> Active</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={p.featured} onChange={(e) => update({ featured: e.target.checked })} className="accent-espresso" /> Featured</label>
          <Button variant="outline" onClick={()=>update({archived:!p.archived,active:false,featured:false})}>{p.archived?"Restore as draft":"Archive"}</Button>
          <Button variant="outline" onClick={()=>setPreview(!preview)}>Toggle preview</Button>
        </div>
        {changedStock && <label className="text-sm md:col-span-2">Reason for stock correction
          <Input {...field("stock_reason","Reason for stock correction")} value={stockReason} maxLength={240} onChange={e=>setStockReason(e.target.value)} placeholder="Use Inventory for roasted stock, offline sales and physical counts."/>
          {hint("stock_reason")}
        </label>}
        {preview && <div className="md:col-span-2 rounded-xl border bg-card p-4 grid gap-5 sm:grid-cols-2"><ProductImage className="aspect-[5/3]" src={p.image_url} alt={p.name}/><div><h3 className="font-serif text-2xl">{p.name}</h3><p>{p.origin} · {p.roast} · {p.process}</p><p>{p.flavor_notes.join(" · ")}</p><p>{p.brew_recommendations.join(", ")}</p><p>{p.dispatch_note}</p>{p.variants.map(v=><p key={v.id}>{v.weight} · {formatNPR(v.price_npr)} · {v.stock} bags</p>)}</div></div>}
        <div className="flex justify-between gap-2 md:col-span-2">
          <Button disabled={saving || uploading} onClick={save} className="bg-espresso text-cream hover:bg-espresso/90">Save changes</Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="text-destructive"><Trash2 className="mr-2 h-4 w-4" /> Delete</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader><AlertDialogTitle>Delete {p.name}?</AlertDialogTitle><AlertDialogDescription>This permanently removes the product and its variants.</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={remove}>Delete</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </details>
  );
}

// ============ GALLERY ============
function GalleryTab() {
  const qc = useQueryClient();
  const { data: images = [] } = useQuery({ queryKey: ["admin-gallery"], queryFn: fetchGallery });
  const [uploading, setUploading] = useState(false);

  const [failed,setFailed]=useState<File[]>([]);
  const refresh=()=>{ void qc.invalidateQueries({queryKey:["admin-gallery"]}); void qc.invalidateQueries({queryKey:["gallery"]}); };
  const onUpload = async (files: FileList | File[]) => {
    setUploading(true);
    for (const file of Array.from(files)) {
      try {
        const url=await uploadImage("gallery",file);
        const {error}=await supabase.from("gallery_images").insert({image_url:url});
        if(error) throw error;
        setFailed(prev=>prev.filter(f=>f!==file));
      } catch (err) {
        setFailed(prev=>prev.includes(file)?prev:[...prev,file]);
        toast({title:file.name,description:err instanceof Error?err.message:"Upload failed",variant:"destructive"});
      }
    }
    setUploading(false);
    refresh();
  };
  const remove = async(id:string,url:string)=>{
    const {error}=await supabase.from("gallery_images").delete().eq("id",id);
    if(error){toast({title:error.message});return;}
    await deleteImage("gallery",url).catch(()=>{});
    refresh();
  };

  return (
    <div>
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-espresso px-4 py-2 text-sm text-cream hover:bg-espresso/90">
        <Upload className="h-4 w-4" /> {uploading ? "Uploading…" : "Upload photos"}
        <input type="file" multiple accept="image/*" className="hidden" disabled={uploading} onChange={(e) => e.target.files && onUpload(e.target.files)} />
      </label>
      {failed.map((file,i)=><Button key={i} disabled={uploading} variant="outline" onClick={()=>onUpload([file])}>Retry {file.name}</Button>)}
      <div className="mt-6 grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {images.map((img) => (
          <div key={img.id} className="group relative overflow-hidden rounded-lg border border-border bg-background">
            <img src={img.image_url} alt={img.alt_text||img.caption||"Gallery image"} onError={e=>{e.currentTarget.alt="Source unavailable. Replace this photo.";}} className="aspect-[4/3] w-full object-cover" loading="lazy" />
            <form className="space-y-2 p-3 text-sm" onSubmit={async e=>{
              e.preventDefault();
              const form=new FormData(e.currentTarget);
              const photo=form.get("photo");
              try {
                const url=photo instanceof File && photo.size?await uploadImage("gallery",photo):img.image_url;
                const {error}=await supabase.from("gallery_images").update({caption:String(form.get("caption")),alt_text:String(form.get("alt")),sort_order:Number(form.get("sort")),image_url:url}).eq("id",img.id);
                if(error) throw error;
                if(url!==img.image_url) await deleteImage("gallery",img.image_url).catch(()=>{});
                refresh();toast({title:"Gallery saved"});
              } catch(err){toast({title:err instanceof Error?err.message:"Save failed",variant:"destructive"});}
            }}>
              <label>Caption<Input name="caption" defaultValue={img.caption??""}/></label>
              <label>Alternative text<Input name="alt" defaultValue={img.alt_text??""}/></label>
              <label>Display order<Input name="sort" type="number" defaultValue={img.sort_order}/></label>
              <label>Replace photo<Input name="photo" type="file" accept="image/png,image/jpeg,image/webp"/></label>
              <Button size="sm">Save photo</Button>
            </form>
            <button aria-label="Delete photo" onClick={() => remove(img.id, img.image_url)} className="absolute right-2 top-2 rounded-full bg-background/90 p-1.5 text-destructive ">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
        {images.length === 0 && <p className="col-span-full text-sm text-muted-foreground">No photos yet.</p>}
      </div>
    </div>
  );
}

// ============ BRANDING ============
function BrandingTab() {
  const qc = useQueryClient();
  const { data: settings } = useQuery({ queryKey: ["admin-settings"], queryFn: fetchAdminSettings });
  const [name, setName] = useState("");
  useEffect(() => { if (settings) setName(settings.brand_name); }, [settings]);

  if (!settings) return null;

  const onUpload = async (file: File) => {
    try {

      const url = await uploadImage("branding", file, "logo");
      const {error}=await supabase.from("settings").update({ logo_url: url }).eq("id", 1);
      if(error) throw error;
      if(settings.logo_url) await deleteImage("branding",settings.logo_url).catch(()=>{});
      qc.invalidateQueries({ queryKey: ["admin-settings"] });
      qc.invalidateQueries({ queryKey: ["settings"] });
      toast({ title: "Logo updated" });
    } catch (e: any) { toast({ title: "Upload failed", description: e?.message, variant: "destructive" }); }
  };

  const removeLogo = async () => {
    const {error}=await supabase.from("settings").update({ logo_url:null }).eq("id",1);
    if(error){toast({title:error.message});return;}
    if(settings.logo_url) await deleteImage("branding",settings.logo_url).catch(()=>{});

    qc.invalidateQueries({ queryKey: ["admin-settings"] });
    qc.invalidateQueries({ queryKey: ["settings"] });
  };

  const saveName = async () => {
    if(!name.trim()) return toast({title:"Brand name required"});
    const {error}=await supabase.from("settings").update({brand_name:name.trim()}).eq("id",1);
    if(error) return toast({title:error.message});
    qc.invalidateQueries({ queryKey: ["admin-settings"] });
    qc.invalidateQueries({ queryKey: ["settings"] });
    toast({ title: "Brand name saved" });
  };

  return (
    <div className="grid max-w-6xl gap-6 rounded-lg border border-border bg-background p-6">
      <div>
        <Label>Brand name</Label>
        <div className="mt-1 flex gap-2"><Input value={name} onChange={(e) => setName(e.target.value)} /><Button onClick={saveName}>Save</Button></div>
      </div>
      <div>
        <Label>Logo</Label>
        <div className="mt-2 flex items-center gap-4">
          <div className="flex h-20 w-40 items-center justify-center rounded-md border border-border bg-cream">
            {settings.logo_url ? <img src={settings.logo_url} alt="" className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-muted-foreground">No logo</span>}
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm hover:bg-secondary">
            <Upload className="h-4 w-4" /> Upload
            <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && onUpload(e.target.files[0])} />
          </label>
          {settings.logo_url && <Button variant="outline" onClick={removeLogo}>Remove</Button>}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">PNG with transparent background works best. Max 2MB.</p>
      </div>
      <HeroEditor settings={settings} />
    </div>
  );
}

// ============ COUPONS ============
function CouponsTab() {
  const qc = useQueryClient();
  const { data: coupons = [] } = useQuery({
    queryKey: ["admin-coupons"],
    queryFn: async () => (await supabase.from("coupons").select("*").order("code")).data ?? [],
  });
  const [draft, setDraft] = useState({ code: "", type: "percent" as "percent" | "flat", value: 10, active: true, expires_on:"", minimum_npr:0, max_uses:"" });

  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-coupons"] });
  const add = async () => {
    const code=draft.code.trim().toUpperCase();
    if(!code || !Number.isInteger(draft.value) || draft.value<=0 || (draft.type==="percent" && draft.value>100) || draft.minimum_npr<0 || (draft.max_uses && Number(draft.max_uses)<1)) return toast({title:"Check coupon code, amount and limits"});
    const {error}=await supabase.from("coupons").upsert({...draft,code,expires_on:draft.expires_on||null,max_uses:draft.max_uses?Number(draft.max_uses):null},{defaultToNull:false});
    if(error) return toast({title:error.message,variant:"destructive"});
    setDraft({code:"",type:"percent",value:10,active:true,minimum_npr:0,expires_on:"",max_uses:""});

    refresh();
  };
  const remove = async (code: string) => { await supabase.from("coupons").delete().eq("code", code); refresh(); };
  const toggle = async (c: any) => { await supabase.from("coupons").update({ active: !c.active }).eq("code", c.code); refresh(); };

  return (
    <div>
      <div className="rounded-lg border border-border bg-background p-4">
        <h3 className="font-serif text-lg">New coupon</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          <Input placeholder="CODE" value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} />
          <select value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as any })} className="h-10 rounded-md border border-border bg-background px-3 text-sm">
            <option value="percent">Percent (%)</option>
            <option value="flat">Flat (Rs.)</option>
          </select>
          <Input type="number" value={draft.value} onChange={(e) => setDraft({ ...draft, value: Number(e.target.value) || 0 })} />
          <Button onClick={add} className="bg-espresso text-cream hover:bg-espresso/90">Save coupon</Button>
        </div>
        <div className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
          <label>Minimum basket (NPR)<Input type="number" min="0" value={draft.minimum_npr} onChange={e=>setDraft({...draft,minimum_npr:Number(e.target.value)})}/></label>
          <label>Valid through (Nepal)<Input type="date" value={draft.expires_on} onChange={e=>setDraft({...draft,expires_on:e.target.value})}/></label>
          <label>Max uses · blank for unlimited<Input type="number" min="1" value={draft.max_uses} onChange={e=>setDraft({...draft,max_uses:e.target.value})}/></label>
        </div>
      </div>
      <div className="mt-6 space-y-2">
        {coupons.map((c: any) => (
          <div key={c.code} className="flex items-center justify-between rounded-lg border border-border bg-background p-4">
            <div>
              <div className="font-mono font-medium">{c.code}</div>
              <div className="text-xs text-muted-foreground">{c.type === "percent" ? `${c.value}% off` : `Rs. ${c.value} off`}</div>
              <p className="text-xs">{c.redemptions} / {c.max_uses??"∞"} used · Min {formatNPR(c.minimum_npr)} · {c.expires_on||"No expiry"}</p>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={()=>setDraft({code:c.code,type:c.type,value:c.value,active:c.active,minimum_npr:c.minimum_npr,max_uses:c.max_uses?.toString()??"",expires_on:c.expires_on??""})}>Edit</Button>
              <Button size="sm" variant={c.active ? "default" : "outline"} onClick={() => toggle(c)}>{c.active ? "Active" : "Inactive"}</Button>
              <Button size="sm" variant="outline" onClick={() => remove(c.code)}>Delete</Button>
            </div>
          </div>
        ))}
        {coupons.length === 0 && <p className="text-sm text-muted-foreground">No coupons yet.</p>}
      </div>
    </div>
  );
}

// ============ SETTINGS ============
function SettingsTab() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["admin-settings"], queryFn: fetchAdminSettings });
  const [s, setS] = useState<Settings | null>(null);
  useEffect(() => { if (data) setS(data); }, [data]);
  if (!s) return null;

  const save = async () => {
    const validPhone=(n:string)=>/^\+?[\d ()-]+$/.test(n) && /^\d{7,15}$/.test(n.replace(/\D/g,""));
    const validEmail=(v:string)=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);
    if(!validPhone(s.whatsapp_number)||[s.wholesale_whatsapp,s.contact_phone].some(n=>n&&!validPhone(n)))return toast({title:"Check phone and WhatsApp numbers"});
    if(!validEmail(s.contact_email)||!validEmail(s.notification_email))return toast({title:"Check both email addresses"});
    if([s.shipping_flat_rate,s.free_shipping_threshold,s.outside_rate??0].some(n=>!Number.isSafeInteger(n)||n<0))return toast({title:"Enter non-negative whole rupees"});
    if(!s.pickup_address?.trim()||(s.bank_transfer_enabled&&!s.bank_details.trim()))return toast({title:"Add a pickup address and any required bank details"});
    if([s.instagram_url,s.facebook_url].some(v=>v&&(!URL.canParse(v)||!v.startsWith("https://")))) return toast({title:"Use full HTTPS social links"});
    const { error } = await supabase.from("settings").update({
      whatsapp_number: s.whatsapp_number.replace(/\D/g,""), wholesale_whatsapp: s.wholesale_whatsapp?.replace(/\D/g,"")||null,
      outside_rate: s.outside_rate ?? null, merchant_qr: s.merchant_qr || null,
      shipping_flat_rate: s.shipping_flat_rate, free_shipping_threshold: s.free_shipping_threshold,
      bank_details: s.bank_details, contact_email: s.contact_email, contact_phone: s.contact_phone,
      pickup_address: s.pickup_address, instagram_url: s.instagram_url, facebook_url: s.facebook_url,
      notification_email: s.notification_email,
      bank_transfer_enabled: s.bank_transfer_enabled,
    }).eq("id", 1);
    if (error) { toast({ title: "Save failed", description: error.message, variant: "destructive" }); return; }
    qc.invalidateQueries({ queryKey: ["admin-settings"] });
    void qc.invalidateQueries({queryKey:["settings-log"]});
    qc.invalidateQueries({ queryKey: ["settings"] });
    toast({ title: "Settings saved" });
  };

  return (
    <div className="grid max-w-3xl gap-4 rounded-lg border border-border bg-background p-6">
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label>WhatsApp number (digits, with country code)</Label><Input value={s.whatsapp_number} onChange={(e) => setS({ ...s, whatsapp_number: e.target.value.replace(/\D/g, "") })} className="mt-1" /></div>
        <div><Label>Wholesale WhatsApp (optional)</Label><Input value={s.wholesale_whatsapp ?? ""} onChange={(e) => setS({ ...s, wholesale_whatsapp: e.target.value.replace(/\D/g, "") || null })} className="mt-1" /></div>
        <div><Label>{s.outside_rate == null ? "Nationwide delivery (Rs.)" : "Kathmandu Valley (Rs.)"}</Label><Input type="number" value={s.shipping_flat_rate} onChange={(e) => setS({ ...s, shipping_flat_rate: Number(e.target.value) || 0 })} className="mt-1" /></div>
        <label className="text-sm">Outside Valley (Rs.) · leave blank for nationwide pricing
          <Input type="number" min="0" max="100000" value={s.outside_rate??""} onChange={e=>setS({...s,outside_rate:e.target.value===""?null:Number(e.target.value)})}/>
        </label>
        <div><Label>Free shipping threshold (Rs.)</Label><Input type="number" value={s.free_shipping_threshold} onChange={(e) => setS({ ...s, free_shipping_threshold: Number(e.target.value) || 0 })} className="mt-1" /></div>
        <div><Label>Contact phone</Label><Input value={s.contact_phone ?? ""} onChange={(e) => setS({ ...s, contact_phone: e.target.value })} className="mt-1" /></div>
        <div><Label>Contact email</Label><Input value={s.contact_email} onChange={(e) => setS({ ...s, contact_email: e.target.value })} className="mt-1" /></div>
        <div><Label>Notification email (orders/inquiries)</Label><Input value={s.notification_email} onChange={(e) => setS({ ...s, notification_email: e.target.value })} className="mt-1" /></div>
        <div><Label>Pickup address</Label><Input value={s.pickup_address ?? ""} onChange={(e) => setS({ ...s, pickup_address: e.target.value })} className="mt-1" /></div>
        <div><Label>Instagram URL</Label><Input value={s.instagram_url ?? ""} onChange={(e) => setS({ ...s, instagram_url: e.target.value })} className="mt-1" /></div>
        <div><Label>Facebook URL</Label><Input value={s.facebook_url ?? ""} onChange={(e) => setS({ ...s, facebook_url: e.target.value })} className="mt-1" /></div>
      </div>
      <div className="space-y-2 text-sm">
        <label>Merchant QR for manual bank transfers (optional PNG)
          <input type="file" className="block max-w-full" accept="image/png" onChange={async e=>{
            const file=e.target.files?.[0];
            if(!file || file.type!=="image/png") return;
            try {
              const url=await uploadImage("branding",file,"merchant");
              setS(old=>old?{...old,merchant_qr:url}:old);
              toast({title:"Scan and verify the merchant before saving settings."});
            } catch {toast({title:"QR upload failed",variant:"destructive"})}
          }}/>
        </label>
        {s.merchant_qr && <><img src={s.merchant_qr} className="w-48" alt="Merchant QR preview"/><Button variant="outline" onClick={()=>setS({...s,merchant_qr:null})}>Remove QR</Button></>}
        <p>Only upload a public merchant code. Customers can see it when bank transfer is enabled. Verify incoming funds manually.</p>
      </div>
      <div><Label>Bank transfer details</Label><Textarea value={s.bank_details} rows={5} onChange={(e) => setS({ ...s, bank_details: e.target.value })} className="mt-1 font-mono text-xs" /></div>
      <div className="flex items-center justify-between rounded-md border border-border bg-card p-4">
        <div>
          <Label className="text-base">Allow Bank Transfer at checkout</Label>
          <p className="mt-1 text-xs text-muted-foreground">When off, customers can only choose Cash on Delivery.</p>
        </div>
        <Switch checked={s.bank_transfer_enabled !== false} onCheckedChange={(v) => setS({ ...s, bank_transfer_enabled: v })} />
      </div>
      <Button onClick={save} className="bg-espresso text-cream hover:bg-espresso/90">Save settings</Button>
      <SettingsLog/>
    </div>
  );
}

// ============ TESTIMONIALS ============
function TestimonialsTab() {
  const qc = useQueryClient();
  const { data: items = [] } = useQuery({
    queryKey: ["admin-testimonials"],
    queryFn: async () => {
      const { data } = await supabase.from("testimonials").select("*").order("sort_order").order("created_at", { ascending: false });
      return (data ?? []) as any[];
    },
  });
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<any>({ kind: "testimonial", author: "", role: "", quote: "", logo_url: "", sort_order: 0, active: false });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin-testimonials"] }); qc.invalidateQueries({ queryKey: ["testimonials"] }); };

  const create = async () => {
    if(!draft.author.trim() || (draft.kind==="testimonial"?!draft.quote.trim():!draft.logo_url)) return toast({title:"Add a name and the quote or logo"});
    const payload={...draft};
    if (!payload.author) payload.author = null;
    if (!payload.role) payload.role = null;
    if (!payload.quote) payload.quote = null;
    if (!payload.logo_url) payload.logo_url = null;
    const { error } = await supabase.from("testimonials").insert(payload);
    if (error) { toast({ title: "Failed", description: error.message, variant: "destructive" }); return; }
    setCreating(false);
    setDraft({ kind: "testimonial", author: "", role: "", quote: "", logo_url: "", sort_order: 0, active: false });
    refresh();
  };

  const onLogoUpload = async (file: File, id?: string) => {
    try {
      const url = await uploadImage("branding", file, `testimonial-${Date.now()}`);
      if (id) {
        await supabase.from("testimonials").update({ logo_url: url }).eq("id", id);
      } else {
        setDraft({ ...draft, logo_url: url });
      }
      refresh();
      toast({ title: "Logo uploaded" });
    } catch (e: any) {
      toast({ title: "Upload failed", description: e?.message, variant: "destructive" });
    }
  };

  const remove = async (id: string) => {
    await supabase.from("testimonials").delete().eq("id", id);
    refresh();
  };
  const toggleActive = async (id: string, active: boolean) => {
    await supabase.from("testimonials").update({ active }).eq("id", id);
    refresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setCreating(true)} className="bg-espresso text-cream hover:bg-espresso/90">
          <Plus className="mr-2 h-4 w-4" /> Add testimonial / logo
        </Button>
      </div>
      <p className="text-sm">New entries are hidden. Confirm permission before showing a quote or partner logo.</p>
      {creating && (
        <div className="rounded-lg border border-dashed border-border bg-background p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Type</Label>
              <select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value })} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="testimonial">Customer testimonial</option>
                <option value="logo">Cafe / partner logo</option>
              </select>
            </div>
            <div><Label>Sort order</Label><Input type="number" value={draft.sort_order} onChange={(e) => setDraft({ ...draft, sort_order: Number(e.target.value) || 0 })} className="mt-1" /></div>
            {draft.kind === "testimonial" ? (
              <>
                <div><Label>Author</Label><Input value={draft.author} onChange={(e) => setDraft({ ...draft, author: e.target.value })} className="mt-1" /></div>
                <div><Label>Role / location</Label><Input value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })} className="mt-1" /></div>
                <div className="sm:col-span-2"><Label>Quote</Label><Textarea rows={3} value={draft.quote} onChange={(e) => setDraft({ ...draft, quote: e.target.value })} className="mt-1" /></div>
              </>
            ) : (
              <>
                <div className="sm:col-span-2"><Label>Cafe / partner name</Label><Input value={draft.author} onChange={(e) => setDraft({ ...draft, author: e.target.value })} className="mt-1" /></div>
                <div className="sm:col-span-2">
                  <Label>Logo</Label>
                  <div className="mt-1 flex items-center gap-3">
                    {draft.logo_url && <img src={draft.logo_url} alt="" className="h-12 w-auto object-contain" />}
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm hover:bg-secondary">
                      <Upload className="h-4 w-4" /> Upload
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && onLogoUpload(e.target.files[0])} />
                    </label>
                  </div>
                </div>
              </>
            )}
          </div>
          <div className="mt-4 flex gap-2">
            <Button onClick={create} className="bg-espresso text-cream hover:bg-espresso/90">Create</Button>
            <Button variant="outline" onClick={() => setCreating(false)}>Cancel</Button>
          </div>
        </div>
      )}
      {items.length === 0 && !creating && <p className="text-muted-foreground">No testimonials yet.</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {items.map((t: any) => (
          <div key={t.id} className="rounded-lg border border-border bg-background p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-xs uppercase tracking-wider text-muted-foreground">{t.kind}</div>
                {t.kind === "testimonial" ? (
                  <>
                    <p className="mt-1 italic">"{t.quote}"</p>
                    <p className="mt-2 text-sm">— {t.author}{t.role ? `, ${t.role}` : ""}</p>
                  </>
                ) : (
                  <div className="mt-2 flex items-center gap-3">
                    {t.logo_url && <img src={t.logo_url} alt={t.author ?? ""} className="h-10 w-auto object-contain" />}
                    <span className="text-sm">{t.author}</span>
                  </div>
                )}
              </div>
              <details className="w-full text-sm"><summary className="cursor-pointer underline">Edit and reorder</summary>
                <form className="space-y-2 py-3" onSubmit={async e=>{
                  e.preventDefault();const form=new FormData(e.currentTarget);
                  const {error}=await supabase.from("testimonials").update({author:String(form.get("author")),role:String(form.get("role")??""),quote:String(form.get("quote")??""),sort_order:Number(form.get("rank"))}).eq("id",t.id);
                  if(error)return toast({title:error.message});refresh();toast({title:"Changes saved"});
                }}>
                  <label>Name<Input name="author" required defaultValue={t.author}/></label>
                  {t.kind==="testimonial" && <><label>Role or location<Input name="role" defaultValue={t.role}/></label><label>Quote<Textarea name="quote" required defaultValue={t.quote}/></label></>}
                  <label>Display order<Input name="rank" type="number" defaultValue={t.sort_order}/></label>
                  <Button size="sm">Save</Button>
                </form>
              </details>
              <div className="flex flex-col gap-2">
                <Button size="sm" variant={t.active ? "default" : "outline"} onClick={() => toggleActive(t.id, !t.active)}>
                  {t.active ? "Active" : "Hidden"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => remove(t.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function HeroEditor({settings}:{settings:Settings}) {
  const qc=useQueryClient();
  const [mobile,setMobile]=useState(false);
  const [draft,setDraft]=useState({headline:settings.headline||"", supporting_text:settings.supporting_text||"",hero_image:settings.hero_image||"",shop_label:settings.shop_label||"",business_label:settings.business_label||""});
  const [busy,setBusy]=useState(false);
  async function image(file:File) {
    setBusy(true);
    try { const url=await uploadImage("branding",file,"hero"); setDraft(d=>({...d,hero_image:url})); }
    catch(e){ toast({title:e instanceof Error?e.message:"Upload failed",variant:"destructive"}); }
    finally{setBusy(false)}
  }
  async function publish(){
    const {error}=await supabase.from("settings").update(draft).eq("id",1);
    if(error) return toast({title:error.message,variant:"destructive"});
    ["settings","admin-settings","settings-log"].forEach(k=>void qc.invalidateQueries({queryKey:[k]}));
    toast({title:"Homepage updated"});
  }
  return <section className="grid min-w-0 gap-4 border-t pt-5">
    <h2 className="font-serif text-2xl">मष्टो / Masto · Homepage</h2>
    <div className="grid gap-3 text-sm md:grid-cols-2">
      <label>Headline<Textarea maxLength={90} value={draft.headline} placeholder="Small batches. Distinct coffees." onChange={e=>setDraft({...draft,headline:e.target.value})}/></label>
      <label>Supporting text<Textarea maxLength={240} value={draft.supporting_text} onChange={e=>setDraft({...draft,supporting_text:e.target.value})}/></label>
      <label>Shop button<Input maxLength={32} value={draft.shop_label} placeholder="Shop Coffee" onChange={e=>setDraft({...draft,shop_label:e.target.value})}/></label>
      <label>Business button<Input maxLength={40} value={draft.business_label} placeholder="Coffee for Your Business" onChange={e=>setDraft({...draft,business_label:e.target.value})}/></label>
      <label>Hero photo<Input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>e.target.files?.[0]&&image(e.target.files[0])}/></label>
      <Button variant="outline" onClick={()=>setDraft({...draft,hero_image:""})}>Use original photo</Button>
    </div>
    <div className="flex flex-wrap gap-3">
      <Button aria-pressed={mobile} variant="outline" onClick={()=>setMobile(!mobile)}>{mobile?"Desktop preview":"Mobile preview"}</Button>
      <Button disabled={busy} onClick={publish}>Publish homepage</Button>
    </div>
    <div className={mobile?"mx-auto w-full max-w-[390px]":"w-full min-w-0"}><RoasteryHero preview settings={draft}/></div>
  </section>;
}

function SettingsLog(){
  const {data}=useQuery({queryKey:["settings-log"],queryFn:async()=>{
    const {data,error}=await supabase.from("settings_history").select("*").order("id",{ascending:false}).limit(10);
    if(error) throw error;
    return data;
  }});
  return <section className="mt-4 border-t pt-4">
    <h3 className="font-serif text-xl">Recent changes</h3>
    {data?.map(row=><p key={row.id} className="mt-2 break-words text-sm">{new Date(row.changed_at).toLocaleString()} · {row.actor?.slice(0,8)||"System"} · {row.fields.join(", ")}</p>)}
    <Button className="mt-4" variant="outline" onClick={async()=>{
      const {error}=await supabase.functions.invoke("send-order-notification",{body:{test:true}});
      toast({title:error?"Test unavailable. Check test inbox and sender configuration.":"Test accepted by email provider",variant:error?"destructive":"default"});
    }}>Send to staging inbox</Button>
  </section>;
}
