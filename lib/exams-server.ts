import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { gradeAnswer, type QType } from "@/lib/quiz";
import { queueInApp } from "@/lib/notify";

const db = () => createAdminClient();
export const GRACE_MS = 30_000;   // network slack when a student submits right at the buzzer

/** Safe-for-students question paper for an attempt: ordered, with NO answer keys. */
export async function getPaper(attempt: { quiz_id: string; question_order: string[] }) {
  const { data } = await db().from("questions").select("id,type,prompt,options,marks,audio_path").eq("quiz_id", attempt.quiz_id);
  const by = new Map((data ?? []).map((q) => [q.id, q]));
  return attempt.question_order.map((id) => by.get(id)).filter(Boolean).map((q: any) => ({ id: q.id, type: q.type as QType, prompt: q.prompt, options: q.options, marks: Number(q.marks), hasAudio: !!q.audio_path }));
}

export async function recomputeScore(attemptId: string) {
  const { data: ans } = await db().from("quiz_answers").select("marks_awarded,answer").eq("attempt_id", attemptId);
  const score = (ans ?? []).reduce((a, r) => a + Number(r.marks_awarded ?? 0), 0);
  const pending = (ans ?? []).some((r) => r.marks_awarded == null);
  await db().from("quiz_attempts").update({ score, needs_manual_review: pending }).eq("id", attemptId);
  return { score, pending };
}

/** Closes an attempt exactly once (compare-and-set on submitted_at) and auto-grades every objective answer with the server-held keys. */
export async function finalizeAttempt(attemptId: string): Promise<boolean> {
  const { data: won } = await db().from("quiz_attempts").update({ submitted_at: new Date().toISOString() }).eq("id", attemptId).is("submitted_at", null).select("id,quiz_id,question_order");
  if (!won?.length) return false;                                            // someone else already finalized
  const a = won[0] as { id: string; quiz_id: string; question_order: string[] };
  const [{ data: qs }, { data: keys }, { data: answers }] = await Promise.all([
    db().from("questions").select("id,type,marks").eq("quiz_id", a.quiz_id),
    db().from("question_answer_keys").select("question_id,correct_answer").in("question_id", a.question_order.length ? a.question_order : ["00000000-0000-0000-0000-000000000000"]),
    db().from("quiz_answers").select("id,question_id,answer").eq("attempt_id", attemptId),
  ]);
  const q = new Map((qs ?? []).map((x) => [x.id, x])), k = new Map((keys ?? []).map((x) => [x.question_id, x.correct_answer]));
  for (const row of answers ?? []) {
    const qq: any = q.get(row.question_id); if (!qq) continue;
    const r = gradeAnswer({ type: qq.type, marks: Number(qq.marks) }, k.get(row.question_id), row.answer);
    await db().from("quiz_answers").update({ is_correct: r.correct, marks_awarded: r.manual ? null : r.marks }).eq("id", row.id);   // null = waiting for a teacher
  }
  await recomputeScore(attemptId);
  await db().from("quiz_attempts").update({ graded_at: new Date().toISOString() }).eq("id", attemptId);
  return true;
}

export async function finalizeIfExpired(attempt: { id: string; submitted_at: string | null; deadline_at: string | null }) {
  if (attempt.submitted_at || !attempt.deadline_at) return false;
  if (Date.now() > new Date(attempt.deadline_at).getTime() + GRACE_MS) return finalizeAttempt(attempt.id);
  return false;
}
/** Safety net for students who closed the tab: run from the daily cron. */
export async function finalizeAllExpired() {
  const { data } = await db().from("quiz_attempts").select("id").is("submitted_at", null).lt("deadline_at", new Date(Date.now() - GRACE_MS).toISOString()).limit(500);
  let n = 0; for (const a of data ?? []) if (await finalizeAttempt(a.id)) n++; return n;
}
export async function notifyResultsReleased(quizId: string, title: string) {
  const { data } = await db().from("quiz_attempts").select("students:student_id(profile_id)").eq("quiz_id", quizId).not("submitted_at", "is", null);
  await queueInApp((data ?? []).map((r: any) => r.students?.profile_id).filter(Boolean), "exam_results", { quiz_id: quizId, title });
}
