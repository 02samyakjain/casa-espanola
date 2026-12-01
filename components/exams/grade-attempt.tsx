import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManageBatch, type Sess } from "@/lib/server/guards";
import { ActionForm } from "@/components/forms/action-form";
import { Field } from "@/components/forms/fields";
import { gradeManual } from "@/lib/actions-exams";
import { QTYPES } from "@/lib/quiz";
export const showAnswer = (type: string, a: any, o: any): string => { if (!a) return "(no answer)";
  switch (type) { case "mcq": case "audio": return o?.[a.index] ?? "(no answer)"; case "true_false": return a.value ? "True" : "False";
    case "match": return (o?.left ?? []).map((l: string, i: number) => `${l} → ${a.pairs?.[i] != null ? o.right[a.pairs[i]] : "?"}`).join("; "); case "sentence_order": return (a.tokens ?? []).join(" "); default: return a.text ?? "(no answer)"; } };
export const showKey = (type: string, k: any, o: any): string => { if (!k) return "";
  switch (type) { case "mcq": case "audio": return o?.[k.index]; case "true_false": return k.value ? "True" : "False"; case "match": return (o?.left ?? []).map((l: string, i: number) => `${l} → ${o.right[k.pairs[i]]}`).join("; "); case "sentence_order": return k.sentence; case "short_answer": return k.sample ?? ""; default: return (k.answers ?? []).join(" / "); } };
export async function GradeAttempt({ s, quizId, attemptId, base }: { s: Sess; quizId: string; attemptId: string; base: string }) {
  const db = createAdminClient();
  const { data: at } = await db.from("quiz_attempts").select("id,quiz_id,score,submitted_at,quizzes:quiz_id(title,batch_id,total_marks),students:student_id(profiles:profile_id(full_name))").eq("id", attemptId).eq("quiz_id", quizId).maybeSingle();
  if (!at || !(await canManageBatch(s, (at as any).quizzes.batch_id))) notFound();
  const { data: ans } = await db.from("quiz_answers").select("id,answer,marks_awarded,is_correct,questions:question_id(id,type,prompt,marks,options,position)").eq("attempt_id", attemptId);
  const ids = (ans ?? []).map((a: any) => a.questions.id); const { data: keys } = ids.length ? await db.from("question_answer_keys").select("question_id,correct_answer").in("question_id", ids) : { data: [] as any[] };
  const k = new Map((keys ?? []).map((x: any) => [x.question_id, x.correct_answer])); const rows = [...(ans ?? [])].sort((a: any, b: any) => a.questions.position - b.questions.position);
  return (<div className="space-y-4"><h1 className="text-3xl font-bold">{(at as any).students?.profiles?.full_name}</h1><p className="text-navy/70">{(at as any).quizzes.title} · score {Number(at.score ?? 0)} / {Number((at as any).quizzes.total_marks)}</p>
    <ActionForm action={gradeManual} submit="Save marks" className="space-y-3"><input type="hidden" name="attempt_id" value={attemptId} />
      {rows.map((a: any) => { const q = a.questions; const manual = a.marks_awarded == null || ["short_answer", "translation"].includes(q.type);
        return (<div key={a.id} className="rounded-xl bg-white p-4 text-sm"><div className="flex justify-between gap-2"><span><span className="mr-2 rounded bg-ivory px-1.5 text-xs">{QTYPES.find((t) => t.value === q.type)?.label}</span>{q.prompt}</span><b>{a.marks_awarded ?? "—"} / {Number(q.marks)}</b></div>
          <p className="mt-2"><span className="text-navy/60">Student: </span>{showAnswer(q.type, a.answer, q.options)}</p><p><span className="text-navy/60">Key: </span>{showKey(q.type, k.get(q.id), q.options)}</p>
          {manual && <div className="mt-2 max-w-[10rem]"><Field label={a.marks_awarded == null ? "Marks (needs marking)" : "Override marks"} name={`m_${a.id}`} type="number" min={0} max={Number(q.marks)} step="0.5" defaultValue={a.marks_awarded ?? ""} /></div>}</div>); })}</ActionForm></div>);
}
