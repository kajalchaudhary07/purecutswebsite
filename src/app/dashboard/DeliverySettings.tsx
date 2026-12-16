"use client";

import { useEffect, useState } from "react";
import { DEFAULT_DELIVERY_RATES, type DeliveryRates } from "@/lib/delivery";

export default function DeliverySettings() {
  const [rates, setRates] = useState<DeliveryRates>(DEFAULT_DELIVERY_RATES);
  const [status, setStatus] = useState("Loading delivery rates...");
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    fetch("/api/delivery", { cache: "no-store" }).then(async (res) => {
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Unable to load rates.");
      setRates(data.rates); setReady(true); setStatus("");
    }).catch(() => setStatus("Could not load delivery rates. Refresh to try again."));
  }, []);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true); setStatus("");
    try {
      const res = await fetch("/api/delivery", { method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(rates) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Unable to save rates.");
      setRates(data.rates); setStatus("Delivery charges saved. New orders will use these rates.");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Unable to save rates."); }
    finally { setSaving(false); }
  };
  return <form onSubmit={save} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 max-w-xl">
    <h2 className="text-lg font-bold">Delivery charges</h2>
    <p className="text-sm text-slate-600">Charges apply to all new orders. Wagholi uses pincode 412207; Pune is identified from the pincode district.</p>
    {([ ["wagholi", "Wagholi (412207)"], ["pune", "Pune district"], ["outsidePune", "Outside Pune"] ] as const).map(([key, label]) => <label key={key} className="block text-sm font-semibold">{label} (₹)
      <input type="number" min="0" max="100000" step="0.01" required disabled={!ready || saving} value={rates[key]} onChange={(e) => setRates({ ...rates, [key]: e.target.valueAsNumber })} className="block mt-1 w-full rounded-lg border border-slate-300 p-2" />
    </label>)}
    <button type="submit" disabled={!ready || saving} className="rounded-lg bg-[#795BCB] text-white px-4 py-2 font-bold disabled:opacity-50">{saving ? "Saving..." : "Save delivery charges"}</button>
    {status && <p role="status" className="text-sm text-slate-700">{status}</p>}
  </form>;
}
