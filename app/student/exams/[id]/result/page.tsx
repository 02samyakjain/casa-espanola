import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { showAnswer, showKey } from "@/components/exams/grade-attempt";
export const dynamic = "force-dynamic";
/** Answer keys are read with the service role ONLY after the release time has passed and the attempt is submitted. */
export default async function Result({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const s = await requireRole("student"); const db = createAdminClient();
  const { data: me } = await db.from("students").select("id").eq("profile_id", s.user.id).maybeSingle(); if (!me) notFound();
  const { data: z } = await db.from("quizzes").select("id,title,total_marks,results_release_at").eq("id", id).maybeSingle();
  const { data: at } = await db.from("quiz_attempts").select("id,score,submitted_at,needs_manual_review").eq("quiz_id", id).eq("student_id", me.id).maybeSingle();
  if (!z || !at?.submitted_at || !z.results_release_at || new Date(z.results_release_at) > new Date()) return (<div className="max-w-xl"><h1 className="mb-3 text-3xl font-bold">{z?.title ?? "Exam"}</h1><p className="rounded-xl bg-white p-5">Results are not available yet.</p></div>);
  const { data: ans } = await db.from("quiz_answers").select("answer,marks_awarded,is_correct,questions:question_id(id,type,prompt,marks,options,position)").eq("attempt_id", at.id);
  const ids = (ans ?? []).map((a: any) => a.questions.id); const { data: keys } = ids.length ? await db.from("question_answer_keys").select("question_id,correct_answer,explanation").in("question_id", ids) : { data: [] as any[] };
  const k = new Map((keys ?? []).map((x: any) => [x.question_id, x])); const rows = [...(ans ?? [])].sort((a: any, b: any) => a.questions.position - b.questions.position); const pct = Math.round((100 * Number(at.score ?? 0)) / (Number(z.total_marks) || 1));
  return (<div className="max-w-3xl space-y-4"><h1 className="text-3xl font-bold">{z.title}</h1>
    <div className="rounded-xl bg-white p-6"><div className="font-display text-5xl font-bold text-navy">{Number(at.score ?? 0)} <span className="text-2xl text-navy/50">/ {Number(z.total_marks)}</span></div><p className="text-navy/60">{pct}%{at.needs_manual_review && " · some answers are still being marked by your teacher, so this score may rise"}</p></div>
    {rows.map((a: any, i: number) => { const q = a.questions; const key: any = k.get(q.id); return (<div key={q.id} className="rounded-xl bg-white p-4 text-sm"><div className="flex justify-between gap-2"><p><b className="mr-1 text-rojo">{i + 1}.</b>{q.prompt}</p><b className={a.is_correct ? "text-green-700" : a.marks_awarded == null ? "text-amber-700" : "text-rojo"}>{a.marks_awarded ?? "pending"} / {Number(q.marks)}</b></div>
      <p className="mt-2"><span className="text-navy/60">Your answer: </span>{showAnswer(q.type, a.answer, q.options)}</p>{!a.is_correct && key && <p><span className="text-navy/60">Correct: </span>{showKey(q.type, key.correct_answer, q.options)}</p>}{key?.explanation && <p className="mt-1 rounded bg-ivory p-2">{key.explanation}</p>}</div>); })}
    <Link className="text-brand underline" href="/student/exams">Back to exams</Link></div>);
}
