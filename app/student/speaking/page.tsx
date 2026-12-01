import { createClient } from "@/lib/supabase/server";
import { VoiceRecorder } from "@/components/speaking/voice-recorder";
import { EmptyState } from "@/components/shared/empty-state";
import { fmt } from "@/lib/time";
import { requireRole } from "@/lib/permissions";
export default async function StudentSpeaking() {
  await requireRole("student");
  const supabase = await createClient();   // RLS scopes tasks, my recordings and feedback
  const [{ data: tasks }, { data: subs }] = await Promise.all([
    supabase.from("speaking_tasks").select("id,title,instructions,due_at,batches:batch_id(name)").order("created_at", { ascending: false }),
    supabase.from("speaking_submissions").select("id,task_id,attempt_no,status,submitted_at,resubmission_requested,speaking_feedback(pronunciation,fluency,vocabulary,grammar,comments)").order("attempt_no"),
  ]);
  return (<div className="space-y-4"><h1 className="text-3xl font-bold">Speaking practice</h1>
    {!tasks?.length ? <EmptyState title="No speaking tasks yet" /> : tasks.map((t: any) => { const mine = (subs ?? []).filter((x: any) => x.task_id === t.id); const last: any = mine[mine.length - 1]; const canSubmit = !last || last.resubmission_requested && last.status === "resubmit_requested";
      return (<div key={t.id} className="rounded-xl bg-white p-5"><div className="font-display text-xl text-navy">{t.title}</div><div className="text-sm text-navy/60">{t.batches?.name}{t.due_at && ` · due ${fmt(t.due_at)}`}</div>{t.instructions && <p className="mt-2 whitespace-pre-line text-sm text-navy/80">{t.instructions}</p>}
        {mine.map((m: any) => <div key={m.id} className="mt-3 border-t pt-3 text-sm"><p className="text-navy/60">Attempt {m.attempt_no} · {fmt(m.submitted_at)} · {m.status.replace("_", " ")}</p><audio controls preload="none" src={`/api/files/speaking/${m.id}`} className="my-2 w-full" />
          {(m.speaking_feedback ?? []).map((f: any, i: number) => <p key={i} className="rounded bg-ivory p-2">Pronunciation {f.pronunciation}/10 · Fluency {f.fluency}/10 · Vocabulary {f.vocabulary}/10 · Grammar {f.grammar}/10{f.comments && <><br />{f.comments}</>}</p>)}</div>)}
        {canSubmit && <div className="mt-4 border-t pt-4"><p className="mb-2 text-sm font-medium text-navy">{last ? "Your teacher asked you to try again" : "Record your answer"}</p><VoiceRecorder taskId={t.id} /></div>}</div>); })}</div>);
}
