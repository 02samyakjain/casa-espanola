import { createAdminClient } from "@/lib/supabase/admin";
import { EmptyState } from "@/components/shared/empty-state";
import { ACADEMY_TZ } from "@/lib/time";
import { requireRole } from "@/lib/permissions";
export default async function Reports({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requireRole("admin");
  const m = (await searchParams).month; const now = new Date().toLocaleDateString("en-CA", { timeZone: ACADEMY_TZ }).slice(0, 7);
  const month = m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : now;
  const [y, mo] = month.split("-").map(Number);
  const from = new Date(Date.UTC(y, mo - 1, 1) - 5.5 * 36e5).toISOString(), to = new Date(Date.UTC(y, mo, 1) - 5.5 * 36e5).toISOString();
  const { data } = await createAdminClient().from("attendance").select("status,students:student_id(student_code,profiles:profile_id(full_name)),class_sessions:session_id!inner(starts_at,batches:batch_id(name))").gte("class_sessions.starts_at", from).lt("class_sessions.starts_at", to).limit(20000);
  const agg = new Map<string, { batch: string; code: string; name: string; total: number; attended: number; absent: number }>();
  (data ?? []).forEach((r: any) => { const b = r.class_sessions?.batches?.name ?? "?"; const key = `${b}|${r.students?.student_code}`; const e = agg.get(key) ?? { batch: b, code: r.students?.student_code, name: r.students?.profiles?.full_name, total: 0, attended: 0, absent: 0 }; e.total++; r.status === "absent" ? e.absent++ : e.attended++; agg.set(key, e); });
  const rows = [...agg.values()].sort((a, b) => a.batch.localeCompare(b.batch) || a.name.localeCompare(b.name));
  return (<div><h1 className="mb-4 text-3xl font-bold">Monthly attendance report</h1>
    <form className="mb-4 flex items-end gap-2"><label className="text-sm text-navy">Month<input type="month" name="month" defaultValue={month} className="ml-2 h-10 rounded-md border border-navy/20 px-3" /></label><button className="h-10 rounded-md bg-navy px-4 text-sm text-white">Show</button></form>
    {!rows.length ? <EmptyState title="No attendance marked in this month" /> : <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Batch</th><th>Student</th><th>Classes</th><th>Attended</th><th>Absent</th><th>%</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.batch + r.code} className="border-b"><td className="p-3">{r.batch}</td><td>{r.name} <span className="font-mono text-xs text-navy/50">{r.code}</span></td><td>{r.total}</td><td>{r.attended}</td><td>{r.absent}</td><td className={r.attended / r.total < 0.75 ? "font-semibold text-rojo" : ""}>{Math.round((100 * r.attended) / r.total)}%</td></tr>)}</tbody></table></div>}</div>);
}
