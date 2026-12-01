import { createAdminClient } from "@/lib/supabase/admin";
import { EmptyState } from "@/components/shared/empty-state";
import { requireRole } from "@/lib/permissions";
export default async function ExamReport() {
  await requireRole("admin");
  const db = createAdminClient();
  const { data } = await db.from("quizzes").select("id,title,total_marks,batch_id,batches:batch_id(name,batch_students(count)),quiz_attempts(score,submitted_at)").order("created_at", { ascending: false }).limit(200);
  const rows = (data ?? []).map((z: any) => { const done = (z.quiz_attempts ?? []).filter((a: any) => a.submitted_at); const t = Number(z.total_marks) || 1; const p = done.map((a: any) => (100 * Number(a.score ?? 0)) / t);
    return { id: z.id, title: z.title, batch: z.batches?.name ?? "?", enrolled: z.batches?.batch_students?.[0]?.count ?? 0, done: done.length, avg: p.length ? Math.round(p.reduce((a: number, b: number) => a + b, 0) / p.length) : null, hi: p.length ? Math.round(Math.max(...p)) : null, lo: p.length ? Math.round(Math.min(...p)) : null }; });
  const byBatch = new Map<string, number[]>(); rows.forEach((r) => { if (r.avg != null) byBatch.set(r.batch, [...(byBatch.get(r.batch) ?? []), r.avg]); });
  return (<div className="space-y-6"><h1 className="text-3xl font-bold">Exam performance</h1>
    {!rows.length ? <EmptyState title="No exams yet" /> : <><section><h2 className="mb-2 text-xl">Batch averages</h2><ul className="divide-y rounded-xl bg-white text-sm">{[...byBatch].map(([b, a]) => <li key={b} className="flex justify-between p-3"><span>{b}</span><b>{Math.round(a.reduce((x, y) => x + y, 0) / a.length)}% across {a.length} exam{a.length > 1 ? "s" : ""}</b></li>)}{!byBatch.size && <li className="p-3 text-navy/60">No submitted attempts yet.</li>}</ul></section>
      <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Exam</th><th>Batch</th><th>Submitted</th><th>Average</th><th>Highest</th><th>Lowest</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id} className="border-b"><td className="p-3">{r.title}</td><td>{r.batch}</td><td>{r.done}/{r.enrolled}</td><td>{r.avg == null ? "—" : `${r.avg}%`}</td><td>{r.hi == null ? "—" : `${r.hi}%`}</td><td>{r.lo == null ? "—" : `${r.lo}%`}</td></tr>)}</tbody></table></div></>}</div>);
}
