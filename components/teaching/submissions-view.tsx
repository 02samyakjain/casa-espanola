import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManageBatch, type Sess } from "@/lib/server/guards";
import { ActionForm } from "@/components/forms/action-form";
import { Field, TextArea, Select } from "@/components/forms/fields";
import { gradeSubmission, updateAssignment, deleteAssignment } from "@/lib/actions-teaching";
import { fmt, toLocalInput } from "@/lib/time";

export async function SubmissionsView({ s, id }: { s: Sess; id: string }) {
  const db = createAdminClient();
  const { data: a } = await db.from("assignments").select("*,batches:batch_id(name)").eq("id", id).maybeSingle();
  if (!a || !(await canManageBatch(s, a.batch_id))) notFound();
  const [{ data: roster }, { data: subs }] = await Promise.all([
    db.from("batch_students").select("student_id,students:student_id(student_code,profiles:profile_id(full_name))").eq("batch_id", a.batch_id),
    db.from("submissions").select("*,submission_feedback(comments,created_at)").eq("assignment_id", id),
  ]);
  const by = new Map((subs ?? []).map((x: any) => [x.student_id, x]));
  return (<div className="space-y-6"><div><h1 className="text-3xl font-bold">{a.title}</h1><p className="text-sm text-navy/70">{a.batches?.name} · due {fmt(a.due_at)} · {a.max_marks} marks {a.reference_path && <> · <a className="text-brand underline" href={`/api/files/reference/${a.id}?dl=1`}>Question sheet</a></>}</p>{a.instructions && <p className="mt-2 whitespace-pre-line text-navy/80">{a.instructions}</p>}</div>
    <details className="rounded-xl bg-white p-4"><summary className="cursor-pointer text-sm font-medium text-navy">Edit or delete this homework</summary>
      <ActionForm action={updateAssignment} submit="Save changes" className="mt-3 grid gap-3 md:grid-cols-2"><input type="hidden" name="id" value={a.id} /><Field label="Title" name="title" defaultValue={a.title} required /><Field label="Deadline (IST)" name="due_at" type="datetime-local" defaultValue={toLocalInput(a.due_at)} required />
        <Field label="Maximum marks" name="max_marks" type="number" min={1} defaultValue={a.max_marks} required /><div className="md:col-span-2"><TextArea label="Instructions" name="instructions" rows={3} defaultValue={a.instructions ?? ""} /></div></ActionForm>
      <ActionForm action={deleteAssignment} submit="Delete homework" variant="outline" className="mt-3"><input type="hidden" name="id" value={a.id} /></ActionForm></details>
    <div className="space-y-4">{(roster ?? []).map((r: any) => { const sub: any = by.get(r.student_id);
      return (<div key={r.student_id} className="rounded-xl bg-white p-5"><div className="flex flex-wrap justify-between gap-2"><b>{r.students?.profiles?.full_name} <span className="font-mono text-xs text-navy/50">{r.students?.student_code}</span></b>
        <span className="rounded bg-ivory px-2 py-0.5 text-xs">{sub ? sub.status.replace("_", " ") : "pending"}</span></div>
        {!sub ? <p className="mt-2 text-sm text-navy/60">Not submitted{new Date(a.due_at) < new Date() ? " (overdue)" : ""}.</p> : <>
          <p className="mt-2 text-sm text-navy/70">Submitted {fmt(sub.submitted_at)}{sub.file_path && <> · <a className="text-brand underline" href={`/api/files/submission/${sub.id}?dl=1`}>Download file</a></>}</p>
          {sub.text_answer && <p className="mt-2 whitespace-pre-line rounded bg-ivory p-3 text-sm">{sub.text_answer}</p>}
          {(sub.submission_feedback ?? []).map((f: any, i: number) => <p key={i} className="mt-2 text-sm text-navy/70">Feedback: {f.comments}</p>)}
          <ActionForm action={gradeSubmission} submit="Save" className="mt-3 grid items-end gap-3 md:grid-cols-4"><input type="hidden" name="submission_id" value={sub.id} />
            <Select label="Outcome" name="outcome" defaultValue={sub.status === "graded" ? "graded" : "graded"} options={[{ value: "graded", label: "Grade" }, { value: "under_review", label: "Under review" }, { value: "returned", label: "Return for correction" }]} />
            <Field label={`Marks (/${a.max_marks})`} name="marks" type="number" step="0.5" min={0} max={a.max_marks} defaultValue={sub.marks ?? ""} />
            <div className="md:col-span-2"><TextArea label="Feedback" name="comments" rows={2} /></div></ActionForm></>}</div>); })}
      {!roster?.length && <p className="text-sm text-navy/60">No students enrolled in this batch.</p>}</div></div>);
}
