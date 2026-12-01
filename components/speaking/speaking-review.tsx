import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManageBatch, type Sess } from "@/lib/server/guards";
import { ActionForm } from "@/components/forms/action-form";
import { Field, TextArea, Select } from "@/components/forms/fields";
import { giveSpeakingFeedback } from "@/lib/actions-speaking";
import { fmt } from "@/lib/time";
export async function SpeakingReview({ s, id }: { s: Sess; id: string }) {
  const db = createAdminClient();
  const { data: t } = await db.from("speaking_tasks").select("*,batches:batch_id(name)").eq("id", id).maybeSingle(); if (!t || !(await canManageBatch(s, t.batch_id))) notFound();
  const [{ data: roster }, { data: subs }] = await Promise.all([db.from("batch_students").select("student_id,students:student_id(student_code,profiles:profile_id(full_name))").eq("batch_id", t.batch_id), db.from("speaking_submissions").select("*,speaking_feedback(pronunciation,fluency,vocabulary,grammar,comments,created_at)").eq("task_id", id).order("attempt_no")]);
  return (<div className="space-y-4"><div><h1 className="text-3xl font-bold">{t.title}</h1><p className="text-sm text-navy/70">{t.batches?.name}{t.due_at && ` · due ${fmt(t.due_at)}`}</p>{t.instructions && <p className="mt-2 whitespace-pre-line text-navy/80">{t.instructions}</p>}</div>
    {(roster ?? []).map((r: any) => { const mine = (subs ?? []).filter((x: any) => x.student_id === r.student_id); const last: any = mine[mine.length - 1];
      return (<div key={r.student_id} className="rounded-xl bg-white p-5"><div className="flex flex-wrap justify-between gap-2"><b>{r.students?.profiles?.full_name} <span className="font-mono text-xs text-navy/50">{r.students?.student_code}</span></b><span className="rounded bg-ivory px-2 py-0.5 text-xs">{last ? last.status.replace("_", " ") : "not submitted"}</span></div>
        {mine.map((m: any) => (<div key={m.id} className="mt-3 border-t pt-3 text-sm"><p className="text-navy/60">Attempt {m.attempt_no} · {fmt(m.submitted_at)}</p><audio controls preload="none" src={`/api/files/speaking/${m.id}`} className="my-2 w-full" />
          {(m.speaking_feedback ?? []).map((f: any, i: number) => <p key={i} className="rounded bg-ivory p-2">Pronunciation {f.pronunciation} · Fluency {f.fluency} · Vocabulary {f.vocabulary} · Grammar {f.grammar}{f.comments && ` — ${f.comments}`}</p>)}
          {m.id === last.id && m.status === "submitted" && (<ActionForm action={giveSpeakingFeedback} submit="Save" className="mt-3 grid items-end gap-3 md:grid-cols-4"><input type="hidden" name="submission_id" value={m.id} />
            {(["pronunciation", "fluency", "vocabulary", "grammar"] as const).map((k) => <Field key={k} label={`${k[0].toUpperCase()}${k.slice(1)} (0–10)`} name={k} type="number" min={0} max={10} required />)}
            <div className="md:col-span-3"><TextArea label="Comments" name="comments" rows={2} /></div><Select label="Outcome" name="outcome" options={[{ value: "graded", label: "Save feedback" }, { value: "resubmit", label: "Ask for resubmission" }]} /></ActionForm>)}</div>))}</div>); })}</div>);
}
