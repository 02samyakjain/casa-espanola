"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { audit } from "@/lib/audit";
import { fail, done, type ActionState } from "@/lib/action-state";
import { canManageBatch, isAdmin, teacherRow } from "@/lib/server/guards";
import { fromLocalInput } from "@/lib/time";
import { verifyUploaded, removeObject } from "@/lib/storage";
import { queueInApp, batchStudentUserIds } from "@/lib/notify";

const db = () => createAdminClient();
const obj = (fd: FormData) => Object.fromEntries(fd);
const uuid = z.string().uuid();
const issue = (e: z.ZodError) => `${e.issues[0]?.path.join(".") || "Form"}: ${e.issues[0]?.message}`;
const bust = (taskId?: string) => { for (const b of ["/admin", "/teacher"]) { revalidatePath(`${b}/speaking`); if (taskId) revalidatePath(`${b}/speaking/${taskId}`); } revalidatePath("/student/speaking"); };

export async function createSpeakingTask(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin", "teacher");
  const p = z.object({ batch_id: uuid, title: z.string().trim().min(2).max(160), instructions: z.string().trim().max(3000).optional(), due_at: z.string().optional() }).safeParse(obj(fd));
  if (!p.success) return fail(issue(p.error));
  if (!(await canManageBatch(s, p.data.batch_id))) return fail("You can only create tasks for your own batches.");
  const due = p.data.due_at ? fromLocalInput(p.data.due_at) : null; if (p.data.due_at && !due) return fail("Invalid due date.");
  const t = isAdmin(s) ? null : await teacherRow(s.user.id);
  const { data, error } = await db().from("speaking_tasks").insert({ batch_id: p.data.batch_id, title: p.data.title, instructions: p.data.instructions || null, due_at: due, created_by: t?.id ?? null }).select("id").single();
  if (error) return fail("Could not create the task.");
  await queueInApp(await batchStudentUserIds(p.data.batch_id), "speaking_new", { title: p.data.title, due_at: due });
  await audit(s.user.id, "create", "speaking_task", data.id); bust(); return done("Speaking task created and students notified.");
}
/** Student: one live attempt per task; another only after the teacher asks for a resubmission. */
export async function submitSpeaking(taskId: string, filePath: string): Promise<ActionState> {
  const s = await requireRole("student");
  if (!uuid.safeParse(taskId).success || !filePath) return fail("Invalid request.");
  if (!(await verifyUploaded("speaking", s.user.id, filePath))) return fail("The recording could not be verified. Please record again.");
  const supabase = await createClient();   // RLS insert policy also requires the task to belong to one of my batches
  const [{ data: task }, { data: me }] = await Promise.all([supabase.from("speaking_tasks").select("id").eq("id", taskId).maybeSingle(), supabase.from("students").select("id").eq("profile_id", s.user.id).maybeSingle()]);
  if (!task || !me) { await removeObject("speaking", filePath); return fail("Task not found."); }
  const { data: prev } = await db().from("speaking_submissions").select("attempt_no,resubmission_requested").eq("task_id", taskId).eq("student_id", me.id).order("attempt_no", { ascending: false }).limit(1);
  if (prev?.length && !prev[0].resubmission_requested) { await removeObject("speaking", filePath); return fail("You have already submitted this task."); }
  const { error } = await supabase.from("speaking_submissions").insert({ task_id: taskId, student_id: me.id, audio_path: filePath, attempt_no: (prev?.[0]?.attempt_no ?? 0) + 1 });
  if (error) { await removeObject("speaking", filePath); return fail("Could not save your recording. Please try again."); }
  await audit(s.user.id, "submit", "speaking_submission", taskId); bust(taskId); return done("Recording submitted.");
}
const score = z.coerce.number().int().min(0).max(10);
export async function giveSpeakingFeedback(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin", "teacher");
  const p = z.object({ submission_id: uuid, pronunciation: score, fluency: score, vocabulary: score, grammar: score, comments: z.string().trim().max(2000).optional(), outcome: z.enum(["graded", "resubmit"]) }).safeParse(obj(fd));
  if (!p.success) return fail(issue(p.error));
  const { data: sub } = await db().from("speaking_submissions").select("id,task_id,status,students:student_id(profile_id),speaking_tasks:task_id(batch_id,title)").eq("id", p.data.submission_id).maybeSingle();
  const task: any = (sub as any)?.speaking_tasks; if (!sub || !task || !(await canManageBatch(s, task.batch_id))) return fail("Not your batch.");
  const t = isAdmin(s) ? null : await teacherRow(s.user.id); if (!isAdmin(s) && !t?.can_grade) return fail("You do not have grading permission.");
  if (p.data.outcome === "resubmit" && !p.data.comments) return fail("Tell the student what to improve.");
  const { error } = await db().from("speaking_feedback").insert({ submission_id: sub.id, teacher_id: t?.id ?? null, pronunciation: p.data.pronunciation, fluency: p.data.fluency, vocabulary: p.data.vocabulary, grammar: p.data.grammar, comments: p.data.comments || null });
  if (error) return fail("Could not save feedback.");
  await db().from("speaking_submissions").update(p.data.outcome === "resubmit" ? { status: "resubmit_requested", resubmission_requested: true } : { status: "graded" }).eq("id", sub.id);
  await queueInApp([(sub as any).students.profile_id], p.data.outcome === "resubmit" ? "speaking_resubmit" : "speaking_feedback", { title: task.title });
  await audit(s.user.id, p.data.outcome === "resubmit" ? "request_resubmit" : "grade", "speaking_submission", sub.id); bust(sub.task_id); return done(p.data.outcome === "resubmit" ? "Resubmission requested." : "Feedback saved.");
}
