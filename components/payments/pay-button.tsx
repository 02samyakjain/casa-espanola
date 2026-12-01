"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => { open(): void; on(e: string, cb: (r: any) => void): void } } }
const loadScript = () => new Promise<boolean>((res) => { if (window.Razorpay) return res(true); const s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js"; s.onload = () => res(true); s.onerror = () => res(false); document.body.appendChild(s); });

export function PayButton({ invoiceId, balance, suggested, enabled }: { invoiceId: string; balance: number; suggested: number; enabled: boolean }) {
  const router = useRouter(); const [amount, setAmount] = useState(String(suggested)); const [msg, setMsg] = useState<{ t: "ok" | "err" | "info"; m: string } | null>(null); const [busy, setBusy] = useState(false);
  if (!enabled) return <p className="text-xs text-navy/60">Online payment is not available yet. Please pay at the academy and the office will record it.</p>;
  async function pay() {
    setMsg(null); const n = Number(amount); if (!(n >= 1) || n > balance) return setMsg({ t: "err", m: `Enter an amount between ₹1 and ₹${balance}.` });
    setBusy(true);
    try {
      const res = await fetch("/api/payments/create-order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ invoice_id: invoiceId, amount: n }) });
      const o = await res.json(); if (!res.ok) throw new Error(o.error ?? "Could not start payment");
      if (!(await loadScript()) || !window.Razorpay) throw new Error("Could not load the payment window. Check your connection.");
      const rz = new window.Razorpay({ key: o.key, order_id: o.order_id, amount: o.amount, currency: "INR", name: "Casa Española", description: "Course fee",
        theme: { color: "#102B57" }, modal: { ondismiss: () => setBusy(false) },
        handler: async (r: any) => {   // browser result is only a hint; the server re-checks with Razorpay
          setMsg({ t: "info", m: "Confirming your payment…" });
          const v = await fetch("/api/payments/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(r) }); const j = await v.json().catch(() => ({}));
          setMsg(j.status === "verified" ? { t: "ok", m: "Payment received. Thank you!" } : { t: "info", m: "Payment is being confirmed. It will show here shortly." }); setBusy(false); router.refresh();
        } });
      rz.on("payment.failed", (r: any) => { setMsg({ t: "err", m: r?.error?.description ?? "Payment failed. You were not charged for a failed attempt." }); setBusy(false); });
      rz.open();
    } catch (e: any) { setMsg({ t: "err", m: e.message }); setBusy(false); }
  }
  return (<div className="flex flex-wrap items-end gap-2"><label className="text-xs text-navy">Amount (₹)<input type="number" min={1} max={balance} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 block h-10 w-32 rounded-md border border-navy/20 px-2 text-sm" /></label>
    <Button variant="accent" onClick={pay} disabled={busy}>{busy ? "Please wait…" : "Pay online (UPI / card)"}</Button>
    {msg && <p role="status" className={`w-full text-sm ${msg.t === "err" ? "text-rojo" : msg.t === "ok" ? "text-green-700" : "text-navy/70"}`}>{msg.m}</p>}</div>);
}
