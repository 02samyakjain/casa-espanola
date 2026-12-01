import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/shared/empty-state";
import { PayButton } from "@/components/payments/pay-button";
import { razorpayConfigured } from "@/lib/payments/razorpay";
import { nextInstallment } from "@/lib/fees";
import { inr } from "@/lib/utils";
import { requireRole } from "@/lib/permissions";
const tone: Record<string, string> = { paid: "text-green-700", overdue: "text-rojo", failed: "text-rojo", pending_verification: "text-amber-700" };
export default async function StudentFees() {
  await requireRole("student");
  const supabase = await createClient();   // RLS: own invoices/payments/receipts only
  const [{ data: invs }, { data: pays }, { data: rcpts }] = await Promise.all([
    supabase.from("student_invoices").select("id,invoice_no,total_amount,amount_paid,status,due_date,invoice_items(description,amount,due_date)").neq("status", "cancelled").order("created_at", { ascending: false }),
    supabase.from("payments").select("id,invoice_id,amount,method,state,paid_on,created_at,reference").neq("state", "created").order("created_at", { ascending: false }),
    supabase.from("payment_receipts").select("id,payment_id,receipt_no"),
  ]);
  const rc = new Map((rcpts ?? []).map((r: any) => [r.payment_id, r]));
  return (<div className="space-y-6"><h1 className="text-3xl font-bold">My fees</h1>
    {!invs?.length ? <EmptyState title="No invoices yet" hint="The academy will raise your fee invoice after admission." /> : invs.map((i: any) => { const bal = Math.round((Number(i.total_amount) - Number(i.amount_paid)) * 100) / 100; const items = (i.invoice_items ?? []).sort((a: any, b: any) => a.due_date.localeCompare(b.due_date)); const nxt = nextInstallment(items, Number(i.amount_paid), i.due_date);
      return (<section key={i.id} className="rounded-xl bg-white p-5"><div className="flex flex-wrap justify-between gap-2"><div className="font-display text-xl text-navy">{i.invoice_no}</div><span className={`text-sm font-medium ${tone[i.status] ?? ""}`}>{i.status.replace("_", " ")}</span></div>
        <div className="mt-2 grid gap-3 text-sm sm:grid-cols-3"><div><div className="text-navy/60">Total fee</div><b>{inr(Number(i.total_amount))}</b></div><div><div className="text-navy/60">Paid</div><b>{inr(Number(i.amount_paid))}</b></div><div><div className="text-navy/60">Balance</div><b>{inr(bal)}</b></div></div>
        {!!items.length && <table className="mt-3 w-full text-sm"><tbody>{items.map((it: any, k: number) => <tr key={k} className="border-t"><td className="py-1.5">{it.description}</td><td>{it.due_date}</td><td className="text-right">{inr(Number(it.amount))}</td></tr>)}</tbody></table>}
        {bal > 0 && <div className="mt-4 border-t pt-4"><PayButton invoiceId={i.id} balance={bal} suggested={nxt?.outstanding ?? bal} enabled={razorpayConfigured()} /></div>}
        <ul className="mt-4 space-y-1 text-sm">{(pays ?? []).filter((p: any) => p.invoice_id === i.id).map((p: any) => <li key={p.id} className="flex flex-wrap justify-between gap-2 border-t pt-1.5"><span>{p.paid_on ?? p.created_at.slice(0, 10)} · {String(p.method).replace("_", " ")}{p.reference ? ` · ${p.reference}` : ""}</span><span className={tone[p.state] ?? ""}>{inr(Number(p.amount))} · {p.state.replace("_", " ")}{rc.get(p.id) && <> · <a className="text-brand underline" target="_blank" href={`/api/receipts/${(rc.get(p.id) as any).id}/pdf`}>Receipt {(rc.get(p.id) as any).receipt_no}</a></>}</span></li>)}</ul></section>); })}</div>);
}
