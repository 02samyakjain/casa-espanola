import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ExamRunner } from "@/components/exams/exam-runner";
import { Button } from "@/components/ui/button";
import { startAttempt } from "@/lib/actions-exams";
import { getPaper, finalizeIfExpired } from "@/lib/exams-server";
import { quizWindow } from "@/lib/quiz";
import { fmt } from "@/lib/time";
export const dynamic = "force-dynamic";
export default async function ExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const s = await requireRole("student");
  const { data: z } = await (await createClient()).from("quizzes").select("id,title,duration_minutes,total_marks,opens_at,closes_at,results_release_at,randomize").eq("id", id).maybeSingle(); if (!z) notFound();   // RLS: only published exams of my batches
  const db = createAdminClient(); const { data: me } = await db.from("students").select("id").eq("profile_id", s.user.id).maybeSingle();
  let { data: at } = me ? await db.from("quiz_attempts").select("id,quiz_id,submitted_at,deadline_at,question_order").eq("quiz_id", id).eq("student_id", me.id).maybeSingle() : { data: null as any };
  if (at && (await finalizeIfExpired(at))) at = { ...at, submitted_at: new Date().toISOString() };
  const released = z.results_release_at && new Date(z.results_release_at) <= new Date();
  if (at?.submitted_at) return (<div className="max-w-xl space-y-3"><h1 className="text-3xl font-bold">{z.title}</h1><div className="rounded-xl bg-white p-5">Your exam has been submitted. {released ? <>Results are out. <Link className="text-brand underline" href={`/student/exams/${id}/result`}>View your results</Link></> : "Your results will appear here once your teacher releases them."}</div></div>);
  if (at) {
    const { data: saved } = await db.from("quiz_answers").select("question_id,answer").eq("attempt_id", at.id);
    const init = Object.fromEntries((saved ?? []).filter((r) => r.answer).map((r) => [r.question_id, r.answer]));
    return <ExamRunner attemptId={at.id} quizId={id} title={z.title} paper={await getPaper(at as any)} initial={init} remainingMs={Math.max(0, new Date(at.deadline_at!).getTime() - Date.now())} />;
  }
  const win = quizWindow(z.opens_at ? new Date(z.opens_at) : null, z.closes_at ? new Date(z.closes_at) : null);
  return (<div className="max-w-xl space-y-4"><h1 className="text-3xl font-bold">{z.title}</h1>
    <div className="space-y-2 rounded-xl bg-white p-5 text-sm"><p>Time limit: <b>{z.duration_minutes} minutes</b> · Total marks: <b>{Number(z.total_marks)}</b></p><p>You get <b>one attempt</b>. The timer starts when you press Start and keeps running if you close the page. Answers save automatically, and the exam submits itself when time runs out.</p>
      {z.closes_at && <p>Closes: {fmt(z.closes_at)}</p>}</div>
    {win === "open" ? <form action={startAttempt}><input type="hidden" name="quiz_id" value={id} /><Button variant="accent" size="lg">Start exam</Button></form> : <p className="rounded-xl bg-white p-5 text-sm">{win === "not_open" ? `This exam opens ${fmt(z.opens_at!)}.` : "This exam is closed."}</p>}</div>);
}
