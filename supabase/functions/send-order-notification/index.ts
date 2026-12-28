import { createClient } from "npm:@supabase/supabase-js@2";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number) => Response.json({ ok: status === 200 }, { status, headers });

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return reply(405);
  const body = await req.json().catch(() => null);
  const id = body?.orderId;
  const test = body?.test === true;
  if (!test && (typeof id !== "string" || id.length !== 36)) return reply(400);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } });
  let actor = null;
  if (test || !body.key) {
    const token = req.headers.get("authorization")?.replace(/^Bearer /i,"");
    if (!token) return reply(401);
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) return reply(401);
    actor = data.user.id;
  }
  if (test) {
    const admin=await db.from("user_roles").select("user_id").eq("user_id",actor).eq("role","admin").maybeSingle();
    if (!admin.data) return reply(403);
  }
  const attempt = test ? null : await db.rpc("claim_order_email", {
    p_id: id, p_key: body.key ?? null, p_actor: actor,
  });
  if (!test && (attempt?.error || !attempt?.data)) return reply(409);

  let detail = "Email service unavailable";
  let accepted = false;
  try {
    const key = Deno.env.get("RESEND_API_KEY")?.trim();
    const from = Deno.env.get("MASTO_ORDER_FROM")?.trim();
    const to = test ? Deno.env.get("MASTO_TEST_INBOX")?.trim()
      : (await db.from("settings").select("notification_email").eq("id", 1).single()).data?.notification_email?.trim();
    if (!key || !from || !to) {
      detail = "Missing " + [!key && "Resend API key", !from && "sender address", !to && "notification inbox"].filter(Boolean).join(", ");
    } else if (!/^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(to)) {
      detail = "Check the notification email in Settings";
    } else {
      // Reserve before contacting Resend. Timeouts count too.
      const slot = await db.rpc("reserve_shop_mail_slot");
      if (slot.error || slot.data !== true) {
        detail = slot.error ? "Email quota check unavailable" : "Shop email limit reached (80 in 24 hours). Retry later.";
      } else {
        const message = test
          ? { subject: "Masto staging notification", text: "Test only. No order was placed." }
          : { subject: "Masto order " + id.slice(0,8).toUpperCase(),
              text: "New webstore order " + id + ". Sign in to the Masto admin dashboard to review it." };
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST", signal: AbortSignal.timeout(12000),
          headers: { Authorization: "Bearer " + key, "Content-Type": "application/json",
            "Idempotency-Key": test ? "test-" + Math.floor(Date.now()/60000) : "masto-order-" + id },
          body: JSON.stringify({ from, to: [to], ...message }),
        });
        accepted = res.ok;
        detail = res.status === 429 ? "Resend rate or quota limit. Retry later."
          : [401,403].includes(res.status) ? "Check Resend key and verified sender domain"
          : "Email provider returned " + res.status;
      }
    }
  } catch { detail = "Email delivery unconfirmed"; }
  if (test) return reply(accepted ? 200 : 503);
  const result = await db.from("order_notifications").update({
    state: accepted ? "accepted" : "failed", detail: accepted ? null : detail, updated_at: new Date().toISOString(),
  }).eq("order_id",id).eq("attempts",attempt?.data);
  return reply(accepted && !result.error ? 200 : 503);
});
