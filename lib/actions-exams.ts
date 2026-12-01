"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { fail, done, type ActionState } from "@/lib/action-state";
import { canManageBatch, isAdmin, teacherRow } from "@/lib/server/guards";
import { fromLocalInput } from "@/lib/time";
import { verifyUploaded } from "@/lib/storage";
import { buildQuestion, sanitizeAnswer, attemptDeadline, quizWindow, seededShuffle, type QType } from "@/lib/quiz";
import { finalizeAttempt, recomputeScore, GRACE_MS, notifyResultsReleased } from "@/lib/exams-server";

const db = () => createAdminClient();
const obj = (fd: FormData) => Object.fromEntries(fd);
const bool = (v: unknown) => v === "on" || v === "true";
const uuid = z.string().uuid();
const issue = (e: z.ZodError) => `${e.issues[0]?.path.join(".") || "Form"}: ${e.issues[0]?.message}`;
const TYPES = ["mcq", "true_false", "fill_blank", "match", "sentence_order", "translation", "short_answer", "audio"] as const;
const bust = (id: string) => { for (const b of ["/admin", "/teacher"]) { revalidatePath(`${b}/exams`); revalidatePath(`${b}/exams/${id}`); } revalidatePath("/student/exams"); };

async function ownQuiz(s: Awaited<ReturnType<typeof requireRole>>, id: string) {
  const { data: z } = await db().from("quizzes").select("*").eq("id", id).maybeSingle();
  return z && (await canManageBatch(s, z.batch_id)) ? z : null;
}
async function refreshTotal(quizId: string) {
  const { data } = await db().from("questions").select("marks").eq("quiz_id", quizId);
  await db().from("quizzes").update({ total_marks: (data ?? []).reduce((a, r) => a + Number(r.marks), 0) }).eq("id", quizId);
}

// ================= staff =================
export async function createQuiz(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin", "teacher");
  const p = z.object({ batch_id: uuid, title: z.string().trim().min(2).max(160), duration_minutes: z.coerce.number().int().min(1).max(300), opens_at: z.string().optional(), closes_at: z.string().optional(), release_mode: z.enum(["immediate", "scheduled", "manual"]), release_at: z.string().optional() }).safeParse(obj(fd));
  if (!p.success) return fail(issue(p.error));
  if (!(await canManageBatch(s, p.data.batch_id))) return fail("You can only create exams for your own batches.");
  const opens = p.data.opens_at ? fromLocalInput(p.data.opens_at) : null, closes = p.data.closes_at ? fromLocalInput(p.data.closes_at) : null;
  if ((p.data.opens_at && !opens) || (p.data.closes_at && !closes)) return fail("Invalid opening or closing time.");
  if (opens && closes && closes <= opens) return fail("The closing time must be after the opening time.");
  let release: string | null = null;
  if (p.data.release_mode === "immediate") release = new Date().toISOString();
  if (p.data.release_mode === "scheduled") { release = fromLocalInput(p.data.release_at); if (!release) return fail("Choose when to release results."); }
  const t = isAdmin(s) ? null : await teacherRow(s.user.id);
  const { data, error } = await db().from("quizzes").insert({ batch_id: p.data.batch_id, title: p.data.title, duration_minutes: p.data.duration_minutes, opens_at: opens, closes_at: closes, results_release_at: release, release_mode: p.data.release_mode, randomize: bool(fd.get("randomize")), created_by: t?.id ?? null }).select("id").single();
  if (error) return fail("Could not create the exam.");
  await audit(s.user.id, "create", "quiz", data.id); bust(data.id); redirect(`${isAdmin(s) ? "/admin" : "/teacher"}/exams/${data.id}`);
}
export async function addQuestion(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin", "teacher");
  const p = z.object({ quiz_id: uuid, type: z.enum(TYPES), prompt: z.string().trim().max(2000).optional(), marks: z.coerce.number().min(0.5).max(100), file_path: z.string().optional() }).safeParse(obj(fd));
  if (!p.success) return fail(issue(p.error));
  const quiz = await ownQuiz(s, p.data.quiz_id); if (!quiz) return fail("Not your exam.");
  const { count: attempts } = await db().from("quiz_attempts").select("id", { count: "exact", head: true }).eq("quiz_id", quiz.id);
  if (attempts) return fail("Students have already started this exam, so its questions are locked.");
  const prompt = p.data.prompt || (p.data.type === "sentence_order" ? "Arrange the words to make a correct sentence." : p.data.type === "match" ? "Match each item on the left with the right one." : "");
  if (!prompt) return fail("Write the question.");
  const built = buildQuestion(p.data.type as QType, { ...(obj(fd) as Record<string, string>), prompt }); if ("error" in built) return fail(built.error);
  let audio: string | null = null;
  if (p.data.type === "audio") { if (!p.data.file_path) return fail("Upload the audio clip."); if ((await verifyUploaded("reference", s.user.id, p.data.file_path)) !== "audio") return fail("The audio file could not be verified."); audio = p.data.file_path; }
  const { count } = await db().from("questions").select("id", { count: "exact", head: true }).eq("quiz_id", quiz.id);
  const { data: q, error } = await db().from("questions").insert({ quiz_id: quiz.id, type: p.data.type, prompt, options: built.options, marks: p.data.marks, audio_path: audio, position: (count ?? 0) + 1 }).select("id").single();
  if (error) return fail("Could not add the question.");
  const { error: e2 } = await db().from("question_answer_keys").insert({ question_id: q.id, correct_answer: built.key, explanation: fd.get("explanation")?.toString().trim().slice(0, 500) || null });
  if (e2) { await db().from("questions").delete().eq("id", q.id); return fail("Could not save the answer key."); }
  await refreshTotal(quiz.id); await audit(s.user.id, "add_question", "quiz", quiz.id); bust(quiz.id); return done("Question added.");
}
export async function deleteQuestion(fd: FormData) {
  const s = await requireRole("admin", "teacher"); const id = uuid.parse(fd.get("id"));
  const { data: q } = await db().from("questions").select("id,quiz_id").eq("id", id).maybeSingle(); if (!q || !(await ownQuiz(s, q.quiz_id))) return;
  const { count } = await db().from("quiz_attempts").select("id", { count: "exact", head: true }).eq("quiz_id", q.quiz_id); if (count) return;
  await db().from("questions").delete().eq("id", id); await refreshTotal(q.quiz_id); await audit(s.user.id, "delete_question", "quiz", q.quiz_id); bust(q.quiz_id);
}
export async function setQuizPublished(fd: FormData) {
  const s = await requireRole("admin", "teacher"); const id = uuid.parse(fd.get("id")); const quiz = await ownQuiz(s, id); if (!quiz) return;
  if (!quiz.is_published) { const { count } = await db().from("questions").select("id", { count: "exact", head: true }).eq("quiz_id", id); if (!count) return; }
  await db().from("quizzes").update({ is_published: !quiz.is_published }).eq("id", id); await audit(s.user.id, quiz.is_published ? "unpublish" : "publish", "quiz", id); bust(id);
}
export async function releaseResults(fd: FormData) {
  const s = await requireRole("admin", "teacher"); const id = uuid.parse(fd.get("id")); const quiz = await ownQuiz(s, id); if (!quiz) return;
  if (quiz.results_release_at && new Date(quiz.results_release_at) <= new Date()) return;
  await db().from("quizzes").update({ results_release_at: new Date().toISOString() }).eq("id", id);
  await notifyResultsReleased(id, quiz.title); await audit(s.user.id, "release_results", "quiz", id); bust(id);
}
export async function gradeManual(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin", "teacher");
  const attemptId = uuid.safeParse(fd.get("attempt_id")); if (!attemptId.success) return fail("Invalid attempt.");
  const { data: at } = await db().from("quiz_attempts").select("id,quiz_id,submitted_at").eq("id", attemptId.data).maybeSingle(); const quiz = at && (await ownQuiz(s, at.quiz_id));
  if (!at || !quiz || !at.submitted_at) return fail("Attempt not found or not yet submitted.");
  if (!isAdmin(s)) { const t = await teacherRow(s.user.id); if (!t?.can_grade) return fail("You do not have grading permission."); }
  const { data: ans } = await db().from("quiz_answers").select("id,question_id,questions:question_id(marks,type)").eq("attempt_id", at.id);
  let saved = 0;
  for (const a of ans ?? []) {
    const raw = fd.get(`m_${a.id}`); if (raw == null || raw === "") continue;
    const max = Number((a as any).questions?.marks), m = Number(raw);
    if (!Number.isFinite(m) || m < 0 || m > max) return fail(`Marks must be between 0 and ${max}.`);
    await db().from("quiz_answers").update({ marks_awarded: m, is_correct: m === max }).eq("id", a.id); saved++;
  }
  const r = await recomputeScore(at.id); await audit(s.user.id, "grade_manual", "quiz_attempt", at.id, { saved }); bust(at.quiz_id); revalidatePath(`/admin/exams/${at.quiz_id}`); revalidatePath(`/teacher/exams/${at.quiz_id}`);
  return done(r.pending ? "Saved. Some answers still need marks." : "Saved. Marking complete.");
}

// ================= student =================
async function myStudentId(userId: string) { const { data } = await db().from("students").select("id").eq("profile_id", userId).maybeSingle(); return data?.id as string | undefined; }
export async function startAttempt(fd: FormData) {
  const s = await requireRole("student"); const quizId = uuid.parse(fd.get("quiz_id"));
  const sid = await myStudentId(s.user.id); if (!sid) return;
  const { data: quiz } = await db().from("quizzes").select("*").eq("id", quizId).maybeSingle();
  if (!quiz || !quiz.is_published) return;
  const { data: enr } = await db().from("batch_students").select("student_id").eq("batch_id", quiz.batch_id).eq("student_id", sid).maybeSingle(); if (!enr) return;
  if (quizWindow(quiz.opens_at ? new Date(quiz.opens_at) : null, quiz.closes_at ? new Date(quiz.closes_at) : null) !== "open") return;
  const { data: qs } = await db().from("questions").select("id,position").eq("quiz_id", quizId).order("position"); if (!qs?.length) return;
  const id = crypto.randomUUID(); const ids = qs.map((q) => q.id); const order = quiz.randomize ? seededShuffle(ids, id) : ids;
  const started = new Date(); const deadline = attemptDeadline(started, quiz.duration_minutes, quiz.closes_at ? new Date(quiz.closes_at) : null);
  await db().from("quiz_attempts").insert({ id, quiz_id: quizId, student_id: sid, started_at: started.toISOString(), deadline_at: deadline.toISOString(), question_order: order });   // unique(quiz_id, student_id): one attempt only
  await audit(s.user.id, "start_attempt", "quiz", quizId); redirect(`/student/exams/${quizId}`);
}
async function persistAnswers(userId: string, attemptId: string, raw: Record<string, unknown>) {
  const sid = await myStudentId(userId); if (!sid) return { ok: false as const, error: "Not a student." };
  const { data: at } = await db().from("quiz_attempts").select("id,quiz_id,student_id,submitted_at,deadline_at,question_order").eq("id", attemptId).maybeSingle();
  if (!at || at.student_id !== sid) return { ok: false as const, error: "Attempt not found." };
  if (at.submitted_at) return { ok: false as const, error: "Already submitted." };
  if (Date.now() > new Date(at.deadline_at!).getTime() + GRACE_MS) return { ok: false as const, error: "Time is up.", expired: true as const };
  const { data: qs } = await db().from("questions").select("id,type,options").in("id", at.question_order);
  const rows: any[] = [];
  for (const q of qs ?? []) { if (!(q.id in raw)) continue; const a = sanitizeAnswer(q.type as QType, q.options, raw[q.id]); rows.push({ attempt_id: at.id, question_id: q.id, answer: a }); }
  if (rows.length) await db().from("quiz_answers").upsert(rows, { onConflict: "attempt_id,question_id" });
  return { ok: true as const, at };
}
export async function saveAnswers(attemptId: string, answers: Record<string, unknown>) {
  const s = await requireRole("student"); if (!uuid.safeParse(attemptId).success) return { ok: false, error: "Invalid." };
  const r = await persistAnswers(s.user.id, attemptId, answers); return r.ok ? { ok: true } : { ok: false, error: r.error, expired: "expired" in r };
}
export async function submitAttempt(attemptId: string, answers: Record<string, unknown>) {
  const s = await requireRole("student"); if (!uuid.safeParse(attemptId).success) return { ok: false, error: "Invalid." };
  const r = await persistAnswers(s.user.id, attemptId, answers);
  if (!r.ok && !("expired" in r)) return { ok: false, error: r.error };
  await finalizeAttempt(attemptId);                       // late submissions are graded on what was autosaved in time
  await audit(s.user.id, "submit_attempt", "quiz_attempt", attemptId); revalidatePath("/student/exams"); return { ok: true, late: !r.ok };
}
