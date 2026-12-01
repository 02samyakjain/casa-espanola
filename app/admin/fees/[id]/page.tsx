import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { ActionForm } from "@/components/forms/action-form";
import { Field, Select } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { recordManualPayment, refundPayment, cancelInvoice } from "@/lib/actions-fees";
import { inr } from "@/lib/utils";
import { requireRole } from "@/lib/permissions";
export default async function InvoiceDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin");
  const { id } = await params; const db = createAdminClient();
  const { data: inv } = await db.from("student_invoices").select("*,students:student_id(student_code,profiles:profile_id(full_name,email)),invoice_items(description,amount,due_date)").eq("id", id).maybeSingle(); if (!inv) notFound();
  const [{ data: pays }, { data: rc }] = await Promise.all([db.from("payments").select("id,method,amount,state,reference,paid_on,notes,created_at,recorded_by,verified_by").eq("invoice_id", id).neq("state", "created").order("created_at"), db.from("payment_receipts").select("id,payment_id,receipt_no")]);
  const r = new Map((rc ?? []).map((x) => [x.payment_id, x])); const bal = Number(inv.total_amount) - Number(inv.amount_paid); const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const open = !["cancelled", "paid"].includes(inv.status);
  return (<div className="space-y-6"><div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-3xl font-bold">{inv.invoice_no}</h1>
      {!(pays ?? []).some((p) => ["verified", "pending_verification"].includes(p.state)) && inv.status !== "cancelled" && <form action={cancelInvoice}><input type="hidden" name="id" value={id} /><Button variant="outline">Cancel invoice</Button></form>}</div>
    <p className="text-navy/70">{(inv as any).students?.profiles?.full_name} ({(inv as any).students?.student_code}) · status <b>{inv.status.replace("_", " ")}</b> · total {inr(Number(inv.total_amount))} · paid {inr(Number(inv.amount_paid))} · balance {inr(bal)}</p>
    <section><h2 className="mb-2 text-xl">Installments</h2><ul className="divide-y rounded-xl bg-white text-sm">{[...(inv as any).invoice_items].sort((a: any, b: any) => a.due_date.localeCompare(b.due_date)).map((it: any, i: number) => <li key={i} className="flex justify-between p-3"><span>{it.description} · due {it.due_date}</span><span>{inr(Number(it.amount))}</span></li>)}</ul></section>
    <section><h2 className="mb-2 text-xl">Payments</h2><ul className="divide-y rounded-xl bg-white text-sm">{(pays ?? []).map((p: any) => <li key={p.id} className="space-y-2 p-3"><div className="flex flex-wrap justify-between gap-2"><span>{p.paid_on ?? p.created_at.slice(0, 10)} · {String(p.method).replace("_", " ")} {p.reference && `· ${p.reference}`}</span><span><b>{inr(Number(p.amount))}</b> · {p.state.replace("_", " ")}{r.get(p.id) && <> · <a className="text-brand underline" target="_blank" href={`/api/receipts/${r.get(p.id)!.id}/pdf`}>{r.get(p.id)!.receipt_no}</a></>}</span></div>
      {p.notes && <p className="text-xs text-navy/60">{p.notes}</p>}
      {p.state === "verified" && <ActionForm action={refundPayment} submit="Refund in full" variant="outline" className="flex flex-wrap items-end gap-2"><input type="hidden" name="id" value={p.id} /><Field label="Refund reason" name="reason" required /></ActionForm>}</li>)}{!pays?.length && <li className="p-3 text-navy/60">No payments yet.</li>}</ul></section>
    {open && <section><h2 className="mb-2 text-xl">Record a manual payment</h2><ActionForm action={recordManualPayment} submit="Record payment" className="max-w-2xl space-y-4 rounded-xl bg-white p-5"><input type="hidden" name="invoice_id" value={id} /><div className="grid gap-4 md:grid-cols-2">
      <Select label="Method" name="method" options={[{ value: "cash", label: "Cash" }, { value: "upi", label: "UPI" }, { value: "bank_transfer", label: "Bank transfer" }]} /><Field label="Amount (₹)" name="amount" type="number" min={1} step="0.01" required />
      <Field label="Payment date" name="paid_on" type="date" defaultValue={today} max={today} required /><Field label="Reference / UTR (required for UPI & bank)" name="reference" /></div><Field label="Notes" name="notes" />
      <p className="text-xs text-navy/60">Stays “pending verification” and does not reduce the balance until another admin verifies it.</p></ActionForm></section>}</div>);
}
