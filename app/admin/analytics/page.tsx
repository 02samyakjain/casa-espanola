import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/permissions";
import { BarChart, HBars } from "@/components/analytics/charts";
import { StatCard } from "@/components/dashboard/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { stageLabel } from "@/lib/crm";
import { inr } from "@/lib/utils";
export const dynamic = "force-dynamic";
const mon = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
export default async function Analytics() {
  await requireRole("admin");
  const supabase = await createClient();   // runs AS the admin: the analytics_* functions refuse anyone who is not an admin
  const [m, src, bh, aging, fin] = await Promise.all([supabase.rpc("analytics_monthly", { p_months: 12 }), supabase.rpc("analytics_lead_sources"), supabase.rpc("analytics_batch_health"), supabase.rpc("analytics_fee_aging"), supabase.from("student_invoices").select("total_amount,amount_paid").neq("status", "cancelled")]);
  if (m.error) throw new Error("Analytics unavailable: " + m.error.message);
  const months = (m.data ?? []) as any[]; const sources = (src.data ?? []) as any[]; const batches = (bh.data ?? []) as any[]; const buckets = (aging.data ?? []) as any[];
  const billed = (fin.data ?? []).reduce((a, r: any) => a + Number(r.total_amount), 0), paid = (fin.data ?? []).reduce((a, r: any) => a + Number(r.amount_paid), 0);
  const totLeads = sources.reduce((a, s) => a + s.total, 0), totConv = sources.reduce((a, s) => a + s.converted, 0); const last12 = (k: string) => months.reduce((a, r) => a + Number(r[k] ?? 0), 0);
  return (<div className="space-y-6"><div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-3xl font-bold">Analytics</h1>
      <div className="flex flex-wrap gap-2 text-sm">{[["monthly", "Monthly"], ["sources", "Lead sources"], ["batches", "Batch health"], ["aging", "Fee aging"]].map(([k, l]) => <Button key={k} asChild size="sm" variant="outline"><a href={`/admin/analytics/export?report=${k}`}>CSV: {l}</a></Button>)}</div></div>
    <div className="grid gap-4 sm:grid-cols-4"><StatCard label="Collected, last 12 months" value={inr(last12("net_collections"))} hint="Verified, net of refunds" /><StatCard label="Collection rate" value={billed ? `${Math.round((100 * paid) / billed)}%` : "—"} hint={`${inr(paid)} of ${inr(billed)} billed`} /><StatCard label="New students, 12 months" value={last12("new_students")} /><StatCard label="Lead conversion" value={totLeads ? `${Math.round((100 * totConv) / totLeads)}%` : "—"} hint={`${totConv} of ${totLeads} leads`} /></div>
    <div className="grid gap-4 lg:grid-cols-2"><BarChart title="Net collections by month (₹)" data={months.map((r) => ({ label: mon(r.month), value: Number(r.net_collections) }))} format={(n) => (n >= 100000 ? `${(n / 100000).toFixed(1)}L` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n))} />
      <BarChart title="New students by month" data={months.map((r) => ({ label: mon(r.month), value: r.new_students }))} color="#D84A4A" />
      <BarChart title="New leads by month" data={months.map((r) => ({ label: mon(r.month), value: r.new_leads }))} color="#1F6FEB" /><BarChart title="Leads converted by month" data={months.map((r) => ({ label: mon(r.month), value: r.conversions }))} color="#15803d" /></div>
    <section><h2 className="mb-2 text-xl">Lead sources</h2>{!sources.length ? <EmptyState title="No leads yet" /> : <div className="grid gap-4 lg:grid-cols-2"><HBars title="Leads by source" data={sources.map((s) => ({ label: stageLabel(s.source), value: s.total }))} />
      <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Source</th><th>Leads</th><th>Converted</th><th>Rate</th><th>Open</th></tr></thead><tbody>{sources.map((s) => <tr key={s.source} className="border-b"><td className="p-3">{stageLabel(s.source)}</td><td>{s.total}</td><td>{s.converted}</td><td>{s.total ? Math.round((100 * s.converted) / s.total) : 0}%</td><td>{s.open}</td></tr>)}</tbody></table></div></div>}</section>
    <section><h2 className="mb-2 text-xl">Batch health</h2>{!batches.length ? <EmptyState title="No active batches" /> : <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Batch</th><th>Teacher</th><th>Seats filled</th><th>Attendance</th><th>Homework done</th><th>Exam average</th></tr></thead>
      <tbody>{batches.map((b) => { const low = (v: number | null, t: number) => v != null && Number(v) < t ? "font-semibold text-rojo" : ""; return <tr key={b.batch_id} className="border-b"><td className="p-3"><Link className="text-brand underline" href={`/admin/batches/${b.batch_id}`}>{b.level} · {b.batch_name}</Link></td><td>{b.teacher ?? "—"}</td><td>{b.enrolled}/{b.capacity}</td><td className={low(b.attendance_pct, 75)}>{b.attendance_pct != null ? `${b.attendance_pct}%` : "—"}</td><td className={low(b.homework_pct, 60)}>{b.homework_pct != null ? `${b.homework_pct}%` : "—"}</td><td className={low(b.exam_avg_pct, 50)}>{b.exam_avg_pct != null ? `${b.exam_avg_pct}%` : "—"}</td></tr>; })}</tbody></table></div>}
      <p className="mt-1 text-xs text-navy/50">Red = below 75% attendance, 60% homework completion or 50% exam average.</p></section>
    <section><h2 className="mb-2 text-xl">Fee aging</h2>{!buckets.length ? <EmptyState title="No outstanding fees" /> : <div className="grid gap-4 lg:grid-cols-2"><HBars title="Outstanding by age (₹)" color="#D84A4A" data={buckets.map((b) => ({ label: b.bucket, value: Number(b.amount) }))} format={(n) => inr(n)} />
      <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Bucket</th><th>Invoices</th><th className="text-right">Amount</th></tr></thead><tbody>{buckets.map((b) => <tr key={b.bucket} className="border-b"><td className="p-3">{b.bucket}</td><td>{b.invoices}</td><td className="text-right">{inr(Number(b.amount))}</td></tr>)}</tbody></table></div></div>}</section></div>);
}
