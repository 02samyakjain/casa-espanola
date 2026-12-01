import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManageBatch, type Sess } from "@/lib/server/guards";
import { ActionForm } from "@/components/forms/action-form";
import { Field, Select } from "@/components/forms/fields";
import { markAttendance, updateSession, deleteSession } from "@/lib/actions-teaching";
import { fmt, toLocalInput } from "@/lib/time";

export async function AttendanceSheet({ s, id }: { s: Sess; id: string }) {
  const db = createAdminClient();
  const { data: cs } = await db.from("class_sessions").select("*,batches:batch_id(name)").eq("id", id).maybeSingle();
  if (!cs || !(await canManageBatch(s, cs.batch_id))) notFound();
  const [{ data: roster }, { data: marks }] = await Promise.all([
    db.from("batch_students").select("student_id,students:student_id(student_code,profiles:profile_id(full_name))").eq("batch_id", cs.batch_id),
    db.from("attendance").select("student_id,status").eq("session_id", id),
  ]);
  const cur = new Map((marks ?? []).map((m) => [m.student_id, m.status]));
  return (<div className="space-y-4"><h1 className="text-3xl font-bold">Attendance</h1><p className="text-navy/70">{cs.batches?.name} · {fmt(cs.starts_at)} · {cs.mode}</p>
    <details className="max-w-xl rounded-xl bg-white p-4"><summary className="cursor-pointer text-sm font-medium text-navy">Reschedule, edit or delete this class</summary>
      <ActionForm action={updateSession} submit="Save changes" className="mt-3 grid gap-3 md:grid-cols-2"><input type="hidden" name="id" value={id} /><Field label="Starts (IST)" name="starts_at" type="datetime-local" defaultValue={toLocalInput(cs.starts_at)} required /><Field label="Ends (IST)" name="ends_at" type="datetime-local" defaultValue={toLocalInput(cs.ends_at)} required />
        <Select label="Mode" name="mode" defaultValue={cs.mode} options={[{ value: "online", label: "Online" }, { value: "offline", label: "Offline" }, { value: "hybrid", label: "Hybrid" }]} /><Field label="Meeting link (https)" name="meeting_url" type="url" defaultValue={cs.meeting_url ?? ""} /><Field label="Location" name="location" defaultValue={cs.location ?? ""} /></ActionForm>
      <ActionForm action={deleteSession} submit="Delete class" variant="outline" className="mt-3"><input type="hidden" name="id" value={id} /></ActionForm></details>
    <ActionForm action={markAttendance} submit="Save attendance" className="max-w-xl space-y-3 rounded-xl bg-white p-5"><input type="hidden" name="session_id" value={id} />
      {(roster ?? []).map((r: any) => <fieldset key={r.student_id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2"><legend className="sr-only">{r.students?.profiles?.full_name}</legend><span className="text-sm">{r.students?.profiles?.full_name}</span>
        <span className="flex gap-3 text-sm">{(["present", "late", "absent"] as const).map((st) => <label key={st} className="flex items-center gap-1"><input type="radio" name={`st_${r.student_id}`} value={st} defaultChecked={(cur.get(r.student_id) ?? "present") === st} />{st}</label>)}</span></fieldset>)}
      {!roster?.length && <p className="text-sm text-navy/60">No students enrolled.</p>}</ActionForm></div>);
}
