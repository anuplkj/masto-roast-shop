import type { Tables } from "@/integrations/supabase/types";
import { formatNPR } from "./api";
type Order = Tables<"orders">;

export const label = (value: string) => value.replace(/_/g, " ").replace(/^./, c => c.toUpperCase());
export const stage = (o: Order) => label(o.packing_stage || o.status);
export const area = (o: Order) => o.delivery === "pickup" ? "Local pickup" :
  o.delivery_zone === "outside" ? "Outside Kathmandu Valley" :
  o.delivery_zone === "valley" ? "Kathmandu Valley" : "Home delivery";
export const method = (o: Order) => o.payment === "bank" ? "Bank transfer" :
  o.delivery === "pickup" ? "Cash at pickup" : "Cash on delivery";

export function printSlip(o: Order & { items: Tables<"order_items">[] }) {
  const win = window.open("", "_blank");
  if (!win) return false;
  win.opener = null;
  win.document.title = "Packing slip " + o.id.slice(0,8).toUpperCase();
  const paper = win.document.createElement("pre");
  paper.style.cssText = "font:16px/1.6 system-ui;white-space:pre-wrap;overflow-wrap:anywhere;margin:25px";
  paper.textContent = [
    "MASTO ARTISAN ROASTERY   /   PACKING SLIP", o.id,
    new Date(o.created_at).toLocaleString("en-GB",{timeZone:"Asia/Kathmandu"}) + " NPT",
    "", area(o) + " · " + stage(o), o.customer_name + " · " + o.customer_phone,
    o.delivery === "pickup" ? "Collect at roastery" : o.customer_address, o.notes || "",
    ...(o.items || []).map(i => "☐  " + i.qty + " × " + i.product_name + " · " + i.weight + " · " + i.grind + "   " + formatNPR(i.qty * i.unit_price)),
    "", "Subtotal   " + formatNPR(o.subtotal), "Discount   " + formatNPR(o.discount),
    "Delivery   " + formatNPR(o.shipping), "Total   " + formatNPR(o.total),
    method(o) + " · " + label(o.payment_state),
  ].join("\n");
  win.document.body.appendChild(paper);
  win.onafterprint = () => win.close();
  win.print();
  return true;
}
