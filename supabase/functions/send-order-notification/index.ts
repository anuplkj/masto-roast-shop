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
    const key=Deno.env.get("RESEND_API_KEY"), from=Deno.env.get("MASTO_ORDER_FROM"), to=Deno.env.get("MASTO_TEST_INBOX");
    if(!key || !from || !to) return reply(503);
    const result=await fetch("https://api.resend.com/emails",{method:"POST",signal:AbortSignal.timeout(12000),
      headers:{Authorization:"Bearer "+key,"Content-Type":"application/json","Idempotency-Key":"test-"+Math.floor(Date.now()/60000)},
      body:JSON.stringify({from,to:[to],subject:"Masto staging notification",text:"Test only. No order was placed."})}).catch(()=>null);
    return reply(result?.ok?200:503);
  }
  const { data: attempt, error } = await db.rpc("claim_order_email", {
    p_id: id, p_key: body.key ?? null, p_actor: actor,
  });
  if (error || !attempt) return reply(409);
  let detail = "Email service unavailable";
  let accepted = false;
  try {
    const key = Deno.env.get("RESEND_API_KEY");
    const from = Deno.env.get("MASTO_ORDER_FROM");
    const { data } = await db.from("settings").select("notification_email").eq("id",1).single();
    if (!key || !from || !data?.notification_email) {
      detail = "Configure sender, recipient and email service";
    } else {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST", signal: AbortSignal.timeout(12000),
        headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "Idempotency-Key": "masto-order-" + id },
        body: JSON.stringify({ from, to: [data.notification_email], subject: "Masto order " + id.slice(0,8).toUpperCase(),
          text: "New webstore order " + id + ". Sign in to the Masto admin dashboard to review it." }),
      });
      accepted = res.ok;
      detail = "Email provider returned " + res.status;
    }
  } catch { detail = "Email delivery unconfirmed"; }
  const result = await db.from("order_notifications").update({
    state: accepted ? "accepted" : "failed", detail: accepted ? null : detail, updated_at: new Date().toISOString(),
  }).eq("order_id",id).eq("attempts",attempt);
  return reply(accepted && !result.error ? 200 : 503);
});
