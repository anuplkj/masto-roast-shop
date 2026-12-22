import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import type { Json } from "@/integrations/supabase/types";
import { comparePack, type Pack } from "@/lib/operations";

type Review = {
  captured_at: string | null;
  packs: Pack[];
  unmapped: { product_code: string; size: number; grams: number }[];
};

export default function OperationsReview() {
  const [input, setInput] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const { data, isError, refetch, isFetching } = useQuery({
    queryKey: ["admin", "operations-review"],
    gcTime: 0,
    refetchInterval: 60000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("operations_review");
      if (error || !data) throw new Error("Stock check failed");
      return data as unknown as Review;
    },
  });

  async function importCounts() {
    setBusy(true);
    setMessage("");
    try {
      const snapshot: Json = JSON.parse(input);
      const { data: saved, error } = await supabase.rpc("import_ops_snapshot", { snapshot });
      if (error) throw error;
      setMessage(saved ? "Comparison updated. Store stock is unchanged." : "Already loaded or older than the saved export.");
      setInput("");
      await refetch();
    } catch {
      setMessage("Import failed. Check the Operations JSON and your admin access, then retry.");
    } finally {
      setBusy(false);
    }
  }

  const packs = data?.packs ?? [];
  const real = packs.filter(p => !p.sample);
  const samples = packs.filter(p => p.sample);
  const stamp = data?.captured_at;
  const stale = !stamp || Date.now() - Date.parse(stamp) > 86400000;

  function row(p: Pack) {
    const result = comparePack(p);
    return <article key={p.sku} className="rounded-xl border bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{p.name} · {p.weight}</h3>
        <span className="rounded bg-muted px-2 py-1 text-xs">{p.active ? "Listed" : "Hidden"}</span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{p.code ?? (p.sample ? "Test product" : "No Operations match")}</p>
      <dl className="my-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {([["Physical bags", p.bags], ["Reserved", p.reserved], ["After holds", result.available], ["Store stock", p.stock]] as const).map(([label, value]) =>
          <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="text-lg font-semibold">{value ?? "—"}</dd></div>)}
      </dl>
      <p className="text-sm font-medium">{result.message}</p>
      <details className="mt-2 text-sm"><summary className="cursor-pointer">SKU and open order references</summary>
        <p className="break-all font-mono">SKU {p.sku}</p>
        {p.refs?.map(id => <p className="break-all font-mono" key={id}>{id.slice(0,8).toUpperCase()} · {id}</p>)}
      </details>
    </article>;
  }

  return <section className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-serif text-2xl">Operations stock comparison</h2>
      <Button variant="outline" disabled={isFetching} onClick={() => refetch()}>Refresh store counts</Button>
    </div>
    <p className="text-sm">Read-only pilot. Physical bags come from a manual Operations export. Open orders count as holds. Store stock already reflects reservations. No stock or sales are posted to Operations.</p>
    {isError ? <p role="alert">Comparison unavailable. Retry before relying on these counts.</p> : !data ? <p>Checking stock…</p> : <>
      <div className="rounded-lg bg-muted p-4 text-sm">
        {stamp ? "Operations export · " + new Date(stamp).toLocaleString("en-GB", { timeZone: "Asia/Kathmandu" }) + " Nepal time" : "No export yet"}
        {stale && <strong className="block">Missing or over 24 hours old. Import a fresh export before reconciling.</strong>}
        <p>Missing or incomplete bag counts are unknown. Confirm differences before changing stock.</p>
      </div>
      {data.unmapped.map(b => <p key={b.product_code + ":" + b.size}>Unmatched Operations pack · {b.product_code} · {b.size} g · {b.grams} g total</p>)}
      <div className="grid gap-4 xl:grid-cols-2">{real.map(row)}</div>
      <details><summary className="cursor-pointer">Test packs excluded from comparisons ({samples.length})</summary>
        <div className="mt-3 grid gap-4 xl:grid-cols-2">{samples.map(row)}</div>
      </details>
    </>}
    <details className="rounded-lg border p-4"><summary className="cursor-pointer font-medium">Import an Operations snapshot</summary>
      <p className="my-3 text-sm">Paste the snapshot JSON from the Operations export query. This replaces only the saved comparison with a newer one.</p>
      <textarea aria-label="Operations snapshot JSON" className="w-full rounded border bg-background p-3 font-mono text-sm" rows={5} maxLength={250000} value={input} onChange={e => setInput(e.target.value)} />
      <Button disabled={busy || !input.trim()} onClick={importCounts}>Import snapshot</Button>
      <p role="status" className="mt-2 text-sm">{message}</p>
    </details>
  </section>;
}
