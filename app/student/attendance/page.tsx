import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/shared/empty-state";
import { fmt } from "@/lib/time";
import { requireRole } from "@/lib/permissions";
export default async function StudentAttendance() {
  await requireRole("student");
  const supabase = await createClient();
  const [{ data: sum }, { data: rows }] = await Promise.all([
    supabase.from("student_attendance_summary").select("batch_id,total_sessions,attended,percentage"),
    supabase.from("attendance").select("status,class_sessions:session_id(starts_at,mode,batches:batch_id(name))").order("marked_at", { ascending: false }).limit(60),
  ]);
  return (<div className="space-y-6"><h1 className="text-3xl font-bold">My attendance</h1>
    {!sum?.length ? <EmptyState title="No attendance recorded yet" /> : <div className="grid gap-4 sm:grid-cols-2">{sum.map((x: any) => <div key={x.batch_id} className="rounded-xl bg-white p-5"><div className="font-display text-4xl font-bold text-navy">{x.percentage}%</div><div className="text-sm text-navy/60">{x.attended} of {x.total_sessions} classes attended (present + late)</div></div>)}</div>}
    {!!rows?.length && <ul className="divide-y rounded-xl bg-white text-sm">{rows.map((r: any, i: number) => <li key={i} className="flex justify-between p-3"><span>{r.class_sessions?.batches?.name} · {r.class_sessions ? fmt(r.class_sessions.starts_at) : ""}</span><span className={r.status === "absent" ? "text-rojo" : ""}>{r.status}</span></li>)}</ul>}</div>);
}
