import Link from "next/link";
import { requireRole } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { StatCard } from "@/components/dashboard/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination, pageParam, range } from "@/components/shared/pagination";
import { Button } from "@/components/ui/button";
import { decideManualPayment } from "@/lib/actions-fees";
import { getSetting } from "@/lib/settings";
import { inr } from "@/lib/utils";
const STATUSES = ["pending", "partially_paid", "overdue", "paid", "failed", "refunded", "cancelled"];
export default async function Fees({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const me = await requireRole("admin"); const sp = await searchParams; const page = pageParam(sp.page); const status = STATUSES.includes(sp.status ?? "") ? sp.status! : "";
  const db = createAdminClient(); const [from, to] = range(page); const selfOk = (await getSetting("allow_self_verify")) === "true";
  let q = db.from("student_invoices").select("id,invoice_no,total_amount,amount_paid,status,due_date,students:student_id(student_code,profiles:profile_id(full_name))", { count: "exact" }).order("created_at", { ascending: false }).range(from, to);
  if (status) q = q.eq("status", status);
  const [{ data: rows, count }, { data: all }, { data: pending }] = await Promise.all([
    q, db.from("student_invoices").select("total_amount,amount_paid,status").neq("status", "cancelled"),
    db.from("payments").select("id,amount,method,reference,paid_on,recorded_by,invoice_id,student_invoices:invoice_id(invoice_no),students:student_id(profiles:profile_id(full_name))").eq("state", "pending_verification").order("created_at"),
  ]);
  const billed = (all ?? []).reduce((a, r) => a + Number(r.total_amount), 0), paid = (all ?? []).reduce((a, r) => a + Number(r.amount_paid), 0);
  const overdue = (all ?? []).filter((r) => r.status === "overdue").length;
  return (<div className="space-y-6"><div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-3xl font-bold">Fees</h1><Button asChild variant="accent"><Link href="/admin/fees/new">New invoice</Link></Button></div>
    <div className="grid gap-4 sm:grid-cols-4"><StatCard label="Total fees billed" value={inr(billed)} /><StatCard label="Collected (verified)" value={inr(paid)} /><StatCard label="Outstanding" value={inr(billed - paid)} /><StatCard label="Overdue invoices" value={overdue} /></div>
    {!!pending?.length && <section><h2 className="mb-2 text-xl">Manual payments awaiting verification ({pending.length})</h2><ul className="divide-y rounded-xl bg-white text-sm">{pending.map((p: any) => { const own = p.recorded_by === me.user.id && !selfOk;
      return <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-3"><span>{p.students?.profiles?.full_name} · {p.student_invoices?.invoice_no} · {String(p.method).replace("_", " ")} {p.reference && `· ${p.reference}`} · {p.paid_on}</span>
        <span className="flex items-center gap-2"><b>{inr(Number(p.amount))}</b>{own ? <span className="text-xs text-navy/50">Recorded by you; another admin must verify</span> : <>
          <form action={decideManualPayment}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="decision" value="approve" /><Button size="sm">Verify</Button></form>
          <form action={decideManualPayment}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="decision" value="reject" /><Button size="sm" variant="outline">Reject</Button></form></>}</span></li>; })}</ul></section>}
    <div className="flex flex-wrap gap-2 text-sm"><Link className={`rounded-full px-3 py-1 ${!status ? "bg-navy text-white" : "bg-white"}`} href="/admin/fees">All</Link>{STATUSES.map((s) => <Link key={s} className={`rounded-full px-3 py-1 ${status === s ? "bg-navy text-white" : "bg-white"}`} href={`/admin/fees?status=${s}`}>{s.replace("_", " ")}</Link>)}</div>
    {!rows?.length ? <EmptyState title="No invoices" /> : <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Invoice</th><th>Student</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th><th /></tr></thead>
      <tbody>{rows.map((r: any) => <tr key={r.id} className="border-b"><td className="p-3 font-mono">{r.invoice_no}</td><td>{r.students?.profiles?.full_name}</td><td>{inr(Number(r.total_amount))}</td><td>{inr(Number(r.amount_paid))}</td><td>{inr(Number(r.total_amount) - Number(r.amount_paid))}</td><td className={r.status === "overdue" ? "font-semibold text-rojo" : ""}>{r.status.replace("_", " ")}</td><td><Link className="text-brand underline" href={`/admin/fees/${r.id}`}>Open</Link></td></tr>)}</tbody></table></div>}
    <Pagination page={page} total={count ?? 0} base="/admin/fees" params={{ status }} /></div>);
}
