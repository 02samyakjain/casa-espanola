"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { audit } from "@/lib/audit";
import { fail, done, type ActionState } from "@/lib/action-state";
import { canManageBatch, isAdmin, teacherRow } from "@/lib/server/guards";
import { verifyUploaded, removeObject } from "@/lib/storage";
import { fromLocalInput } from "@/lib/time";
import { queueInApp, batchStudentUserIds } from "@/lib/notify";

const db = () => createAdminClient();
const obj = (fd: FormData) => Object.fromEntries(fd);
const bool = (v: unknown) => v === "on" || v === "true";
const issue = (e: z.ZodError) => `${e.issues[0]?.path.join(".") || "Form"}: ${e.issues[0]?.message}`;
const uuid = z.string().uuid();

// ============ MATERIALS ============
export async function uploadMaterial(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin", "teacher");
  const p = z.object({ title: z.string().trim().min(2).max(160), description: z.string().trim().max(1000).optional(), lesson_id: uuid.optional().or(z.literal("")), file_path: z.string().min(5, "Upload a file first") }).safeParse(obj(fd));
  if (!p.success) return fail(issue(p.error));
  const batchIds = [...new Set(fd.getAll("batch_ids").map(String))].filter((b) => uuid.safeParse(b).success);
  if (!batchIds.length) return fail("Select at least one batch.");
  if (!isAdmin(s)) { const t = await teacherRow(s.user.id); if (!t?.can_upload_materials) return fail("You do not have permission to upload materials."); }
  for (const b of batchIds) if (!(await canManageBatch(s, b))) return fail("You can only assign materials to your own batches.");
  const kind = await verifyUploaded("materials", s.user.id, p.data.file_path); if (!kind) return fail("The uploaded file could not be verified. Please upload it again.");
  const { data, error } = await db().from("materials").insert({ title: p.data.title, description: p.data.description || null, lesson_id: p.data.lesson_id || null, file_type: kind, storage_path: p.data.file_path, is_published: bool(fd.get("is_published")), allow_download: bool(fd.get("allow_download")), uploaded_by: s.user.id }).select("id").single();
  if (error) { await removeObject("materials", p.data.file_path); return fail("Could not save the material."); }
  await db().from("material_batches").insert(batchIds.map((batch_id) => ({ material_id: data.id, batch_id })));
  await audit(s.user.id, "upload", "material", data.id); revalidatePath("/admin/materials"); revalidatePath("/teacher/materials"); return done("Material uploaded.");
}
async function ownMaterial(s: Awaited<ReturnType<typeof requireRole>>, id: string) {
  const { data } = await db().from("materials").select("id,uploaded_by,storage_path,is_published").eq("id", id).maybeSingle();
  return data && (isAdmin(s) || data.uploaded_by === s.user.id) ? data : null;
}
export async function toggleMaterial(fd: FormData) {
  const s = await requireRole("admin", "teacher"); const id = uuid.parse(fd.get("id"));
  const m = await ownMaterial(s, id); if (!m) return;
  await db().from("materials").update({ is_published: !m.is_published }).eq("id", id);
  await audit(s.user.id, m.is_published ? "unpublish" : "publish", "material", id); revalidatePath("/admin/materials"); revalidatePath("/teacher/materials");
}
export async function deleteMaterial(fd: FormData) {
  const s = await requireRole("admin", "teacher"); const id = uuid.parse(fd.get("id"));
  const m = await ownMaterial(s, id); if (!m) return;
  await removeObject("materials", m.storage_path); await db().from("materials").delete().eq("id", id);
  await audit(s.user.id, "delete", "material", id); revalidatePath("/admin/materials"); revalidatePath("/teacher/materials");
}

// ============ HOMEWORK ============
export async function createAssignment(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin", "teacher");
  const p = z.object({ batch_id: uuid, title: z.string().trim().min(2).max(160), instructions: z.string().trim().max(4000).optional(), due_at: z.string().min(1, "Set a deadline"), max_marks: z.coerce.number().min(1).max(1000), file_path: z.string().optional() }).safeParse(obj(fd));
  if (!p.success) return fail(issue(p.error));
  if (!(await canManageBatch(s, p.data.batch_id))) return fail("You can only create homework for your own batches.");
  const due = fromLocalInput(p.data.due_at); if (!due) return fail("Invalid deadline.");
  let ref: string | null = null;
  if (p.data.file_path) { if (!(await verifyUploaded("reference", s.user.id, p.data.file_path))) return fail("The reference file could not be verified."); ref = p.data.file_path; }
  const t = isAdmin(s) ? null : await teacherRow(s.user.id);
  const { data, error } = await db().from("assignments").insert({ batch_id: p.data.batch_id, title: p.data.title, instructions: p.data.instructions || null, due_at: due, max_marks: p.data.max_marks, reference_path: ref, created_by: t?.id ?? null }).select("id").single();
  if (error) return fail("Could not create the assignment.");
  await queueInApp(await batchStudentUserIds(p.data.batch_id), "homework_new", { assignment_id: data.id, title: p.data.title, due_at: due });
  await audit(s.user.id, "create", "assignment", data.id); revalidatePath("/admin/homework"); revalidatePath("/teacher/homework"); return done("Homework created and students notified.");
}
export async function submitHomework(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("student");
  const p = z.object({ assignment_id: uuid, text_answer: z.string().trim().max(5000).optional(), file_path: z.string().optional() }).safeParse(obj(fd));
  if (!p.success) return fail(issue(p.error));
  if (!p.data.file_path && !p.data.text_answer) return fail("Upload a file or write an answer.");
  if (p.data.file_path && !(await verifyUploaded("submissions", s.user.id, p.data.file_path))) return fail("The uploaded file could not be verified.");
  const supabase = await createClient();   // RLS: assignment visible only if the student is in the batch
  const [{ data: a }, { data: me }] = await Promise.all([supabase.from("assignments").select("id,due_at").eq("id", p.data.assignment_id).maybeSingle(), supabase.from("students").select("id").eq("profile_id", s.user.id).maybeSingle()]);
  if (!a || !me) return fail("Assignment not found.");
  const { data: ex } = await supabase.from("submissions").select("id,status").eq("assignment_id", a.id).eq("student_id", me.id).maybeSingle();
  if (ex && ex.status !== "returned") return fail("You have already submitted this homework.");
  const status = new Date() > new Date(a.due_at) ? "late" : "submitted";
  const row = { file_path: p.data.file_path || null, text_answer: p.data.text_answer || null, status, submitted_at: new Date().toISOString() };
  const { error } = ex ? await supabase.from("submissions").update(row).eq("id", ex.id) : await supabase.from("submissions").insert({ ...row, assignment_id: a.id, student_id: me.id });
  if (error) return fail("Could not submit. Please try again.");
  revalidatePath("/student/homework"); return done(status === "late" ? "Submitted (marked late)." : "Homework submitted.");
}
export async function gradeSubmission(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin", "teacher");
  const p = z.object({ submission_id: uuid, outcome: z.enum(["under_review", "graded", "returned"]), marks: z.string().optional(), comments: z.string().trim().max(3000).optional() }).safeParse(obj(fd));
  if (!p.success) return fail(issue(p.error));
  const { data: sub } = await db().from("submissions").select("id,assignment_id,student_id,assignments:assignment_id(batch_id,max_marks,title),students:student_id(profile_id)").eq("id", p.data.submission_id).maybeSingle();
  const a: any = (sub as any)?.assignments; if (!sub || !a) return fail("Submission not found.");
  if (!(await canManageBatch(s, a.batch_id))) return fail("Not your batch.");
  const t = isAdmin(s) ? null : await teacherRow(s.user.id); if (!isAdmin(s) && !t?.can_grade) return fail("You do not have grading permission.");
  let marks: number | null = null;
  if (p.data.outcome === "graded") { marks = Number(p.data.marks); if (!Number.isFinite(marks) || marks < 0 || marks > Number(a.max_marks)) return fail(`Marks must be between 0 and ${a.max_marks}.`); }
  if (p.data.outcome === "returned" && !p.data.comments) return fail("Explain what needs correcting.");
  const { error } = await db().from("submissions").update({ status: p.data.outcome, marks }).eq("id", sub.id); if (error) return fail("Could not save the grade.");
  if (p.data.comments) await db().from("submission_feedback").insert({ submission_id: sub.id, teacher_id: t?.id ?? null, comments: p.data.comments });
  if (p.data.outcome !== "under_review") await queueInApp([(sub as any).students.profile_id], p.data.outcome === "graded" ? "homework_graded" : "homework_returned", { title: a.title, marks, max: a.max_marks });
  await audit(s.user.id, p.data.outcome, "submission", sub.id, { marks }); revalidatePath(`/teacher/homework/${sub.assignment_id}`); revalidatePath(`/admin/homework/${sub.assignment_id}`); return done("Saved.");
}

// ============ CLASSES & ATTENDANCE ============
export async function createSessions(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin", "teacher");
  const p = z.object({ batch_id: uuid, starts_at: z.string().min(1), ends_at: z.string().min(1), mode: z.enum(["online", "offline", "hybrid"]), meeting_url: z.string().trim().url().startsWith("https://", "Meeting link must be https").optional().or(z.literal("")), location: z.string().trim().max(200).optional(), weeks: z.coerce.number().int().min(1).max(26) }).safeParse(obj(fd));
  if (!p.success) return fail(issue(p.error));
  if (!(await canManageBatch(s, p.data.batch_id))) return fail("You can only schedule classes for your own batches.");
  const start = fromLocalInput(p.data.starts_at), end = fromLocalInput(p.data.ends_at); if (!start || !end || end <= start) return fail("End time must be after the start time.");
  if (p.data.mode !== "offline" && !p.data.meeting_url) return fail("Add the online meeting link.");
  if (p.data.mode !== "online" && !p.data.location) return fail("Add the classroom location.");
  const { data: b } = await db().from("batches").select("teacher_id").eq("id", p.data.batch_id).single();
  const rows = Array.from({ length: p.data.weeks }, (_, i) => ({ batch_id: p.data.batch_id, teacher_id: b?.teacher_id ?? null, mode: p.data.mode, meeting_url: p.data.meeting_url || null, location: p.data.location || null,
    starts_at: new Date(new Date(start).getTime() + i * 7 * 864e5).toISOString(), ends_at: new Date(new Date(end).getTime() + i * 7 * 864e5).toISOString() }));
  const { error } = await db().from("class_sessions").insert(rows); if (error) return fail("Could not schedule classes.");
  await queueInApp(await batchStudentUserIds(p.data.batch_id), "class_scheduled", { starts_at: start, count: rows.length });
  await audit(s.user.id, "schedule", "class_session", p.data.batch_id, { count: rows.length }); revalidatePath("/admin/classes"); revalidatePath("/teacher/classes"); return done(`${rows.length} class${rows.length > 1 ? "es" : ""} scheduled.`);
}
export async function markAttendance(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin", "teacher");
  const sessionId = uuid.safeParse(fd.get("session_id")); if (!sessionId.success) return fail("Invalid session.");
  const { data: cs } = await db().from("class_sessions").select("id,batch_id,starts_at").eq("id", sessionId.data).maybeSingle(); if (!cs) return fail("Session not found.");
  if (!(await canManageBatch(s, cs.batch_id))) return fail("Not your batch.");
  if (new Date(cs.starts_at) > new Date(Date.now() + 36e5)) return fail("Attendance can be marked once the class has started.");
  const { data: roster } = await db().from("batch_students").select("student_id").eq("batch_id", cs.batch_id);
  const ok = new Set((roster ?? []).map((r) => r.student_id));
  const rows: any[] = [];
  for (const [k, v] of fd.entries()) { if (!k.startsWith("st_")) continue; const sid = k.slice(3); if (!ok.has(sid) || !["present", "absent", "late"].includes(String(v))) continue; rows.push({ session_id: cs.id, student_id: sid, status: v, marked_by: s.user.id, marked_at: new Date().toISOString() }); }
  if (!rows.length) return fail("Nothing to save.");
  const { error } = await db().from("attendance").upsert(rows, { onConflict: "session_id,student_id" }); if (error) return fail("Could not save attendance.");
  await audit(s.user.id, "mark_attendance", "class_session", cs.id, { students: rows.length }); revalidatePath(`/teacher/classes/${cs.id}`); revalidatePath(`/admin/classes/${cs.id}`); return done("Attendance saved.");
}

// ============ EDIT / DELETE ============
export async function updateAssignment(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin", "teacher");
  const p = z.object({ id: uuid, title: z.string().trim().min(2).max(160), instructions: z.string().trim().max(4000).optional(), due_at: z.string().min(1), max_marks: z.coerce.number().min(1).max(1000) }).safeParse(obj(fd));
  if (!p.success) return fail(issue(p.error));
  const { data: a } = await db().from("assignments").select("batch_id").eq("id", p.data.id).maybeSingle(); if (!a || !(await canManageBatch(s, a.batch_id))) return fail("Not your batch.");
  const due = fromLocalInput(p.data.due_at); if (!due) return fail("Invalid deadline.");
  const { data: top } = await db().from("submissions").select("marks").eq("assignment_id", p.data.id).not("marks", "is", null).order("marks", { ascending: false }).limit(1);
  if (top?.length && Number(top[0].marks) > p.data.max_marks) return fail(`Maximum marks cannot be below marks already awarded (${top[0].marks}).`);
  const { error } = await db().from("assignments").update({ title: p.data.title, instructions: p.data.instructions || null, due_at: due, max_marks: p.data.max_marks }).eq("id", p.data.id); if (error) return fail("Could not save.");
  await audit(s.user.id, "update", "assignment", p.data.id); revalidatePath(`/teacher/homework/${p.data.id}`); revalidatePath(`/admin/homework/${p.data.id}`); return done("Homework updated.");
}
export async function deleteAssignment(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin", "teacher"); const id = uuid.safeParse(fd.get("id")); if (!id.success) return fail("Invalid.");
  const { data: a } = await db().from("assignments").select("batch_id,reference_path").eq("id", id.data).maybeSingle(); if (!a || !(await canManageBatch(s, a.batch_id))) return fail("Not your batch.");
  const { count } = await db().from("submissions").select("id", { count: "exact", head: true }).eq("assignment_id", id.data);
  if (count) return fail("Students have already submitted work, so this homework cannot be deleted.");
  if (a.reference_path) await removeObject("reference", a.reference_path);
  await db().from("assignments").delete().eq("id", id.data); await audit(s.user.id, "delete", "assignment", id.data);
  revalidatePath("/teacher/homework"); revalidatePath("/admin/homework"); return done("Homework deleted. Go back to the list.");
}
export async function updateSession(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin", "teacher");
  const p = z.object({ id: uuid, starts_at: z.string().min(1), ends_at: z.string().min(1), mode: z.enum(["online", "offline", "hybrid"]), meeting_url: z.string().trim().url().startsWith("https://").optional().or(z.literal("")), location: z.string().trim().max(200).optional() }).safeParse(obj(fd));
  if (!p.success) return fail(issue(p.error));
  const { data: c } = await db().from("class_sessions").select("batch_id").eq("id", p.data.id).maybeSingle(); if (!c || !(await canManageBatch(s, c.batch_id))) return fail("Not your batch.");
  const st = fromLocalInput(p.data.starts_at), en = fromLocalInput(p.data.ends_at); if (!st || !en || en <= st) return fail("End time must be after the start time.");
  if (p.data.mode !== "offline" && !p.data.meeting_url) return fail("Add the online meeting link."); if (p.data.mode !== "online" && !p.data.location) return fail("Add the classroom location.");
  const { error } = await db().from("class_sessions").update({ starts_at: st, ends_at: en, mode: p.data.mode, meeting_url: p.data.meeting_url || null, location: p.data.location || null }).eq("id", p.data.id); if (error) return fail("Could not save.");
  await queueInApp(await batchStudentUserIds(c.batch_id), "class_changed", { starts_at: st });
  await audit(s.user.id, "update", "class_session", p.data.id); revalidatePath(`/teacher/classes/${p.data.id}`); revalidatePath(`/admin/classes/${p.data.id}`); return done("Class updated and students notified.");
}
export async function deleteSession(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin", "teacher"); const id = uuid.safeParse(fd.get("id")); if (!id.success) return fail("Invalid.");
  const { data: c } = await db().from("class_sessions").select("batch_id").eq("id", id.data).maybeSingle(); if (!c || !(await canManageBatch(s, c.batch_id))) return fail("Not your batch.");
  const { count } = await db().from("attendance").select("id", { count: "exact", head: true }).eq("session_id", id.data);
  if (count) return fail("Attendance has already been marked for this class, so it cannot be deleted.");
  await db().from("class_sessions").delete().eq("id", id.data); await audit(s.user.id, "delete", "class_session", id.data);
  revalidatePath("/teacher/classes"); revalidatePath("/admin/classes"); return done("Class deleted. Go back to the list.");
}
