"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

export function LeadForm({ kind }: { kind: "enquiry" | "demo" }) {
  const [state, setState] = useState<{ status: "idle" | "sending" | "done" | "error"; msg?: string }>({ status: "idle" });
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState({ status: "sending" });
    const body = Object.fromEntries(new FormData(e.currentTarget));
    const res = await fetch("/api/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, kind }) });
    const json = await res.json().catch(() => ({}));
    setState(res.ok ? { status: "done", msg: json.message } : { status: "error", msg: json.error ?? "Something went wrong. Please try again." });
  }
  if (state.status === "done") return <div role="status" className="rounded-xl bg-ivory p-6 text-navy">{state.msg ?? "Thank you! We will contact you shortly."}</div>;
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div><Label htmlFor="name">Full name</Label><Input id="name" name="name" required minLength={2} /></div>
      <div className="grid gap-4 md:grid-cols-2">
        <div><Label htmlFor="phone">Phone / WhatsApp</Label><Input id="phone" name="phone" type="tel" required /></div>
        <div><Label htmlFor="email">Email (optional)</Label><Input id="email" name="email" type="email" /></div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div><Label htmlFor="course">Level</Label>
          <select id="course" name="course" className="h-10 w-full rounded-md border border-navy/20 px-3 text-sm"><option value="">Not sure</option><option>A1</option><option>A2</option><option>B1</option><option>B2</option></select></div>
        <div><Label htmlFor="mode">Mode</Label>
          <select id="mode" name="mode" className="h-10 w-full rounded-md border border-navy/20 px-3 text-sm"><option value="online">Online</option><option value="offline">Offline</option><option value="hybrid">Either</option></select></div>
      </div>
      {kind === "demo" && <div><Label htmlFor="preferred_at">Preferred date &amp; time</Label><Input id="preferred_at" name="preferred_at" type="datetime-local" required /></div>}
      <label className="flex items-start gap-2 text-sm text-navy"><input type="checkbox" name="whatsapp_consent" className="mt-1 h-4 w-4" /><span>It is OK to contact me on WhatsApp about my enquiry (optional). Reply STOP at any time to opt out.</span></label>
      <div className="hidden" aria-hidden><input name="website" tabIndex={-1} autoComplete="off" /></div>
      {state.status === "error" && <p role="alert" className="text-sm text-rojo">{state.msg}</p>}
      <Button type="submit" variant="accent" disabled={state.status === "sending"}>{state.status === "sending" ? "Sending…" : kind === "demo" ? "Book my free demo" : "Send enquiry"}</Button>
    </form>
  );
}
