"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { fail, done, type ActionState } from "@/lib/action-state";
import { parseTimetable } from "@/lib/timetable";
import { newUser, createAccount } from "@/lib/server/accounts";

const db = () => createAdminClient();
const obj = (fd: FormData) => Object.fromEntries(fd);
const bool = (v: unknown) => v === "on" || v === "true";
const firstIssue = (e: z.ZodError) => e.issues[0]?.message ? `${e.issues[0].path.join(".") || "Form"}: ${e.issues[0].message}` : "Please check the form.";
const dup = (e: { code?: string } | null, msg: string) => (e?.code === "23505" ? msg : "Could not save. Please try again.");

// ---------------- Courses ----------------
const courseSchema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,40}$/, "lowercase letters, numbers, hyphens"),
  level: z.enum(["A1", "A2", "B1", "B2"]),
  description: z.string().trim().max(2000).optional(),
  syllabus: z.string().trim().max(8000).optional(),
  duration_weeks: z.coerce.number().int().min(1).max(104),
  fee_amount: z.coerce.number().min(0).max(1_000_000),
});
export async function saveCourse(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = courseSchema.safeParse(obj(fd)); if (!p.success) return fail(firstIssue(p.error));
  const { id, ...v } = p.data; const row = { ...v, is_published: bool(fd.get("is_published")) };
  if (id) {
    const { error } = await db().from("courses").update(row).eq("id", id); if (error) return fail(dup(error, "That slug is already used."));
    await audit(s.user.id, "update", "course", id); revalidatePath("/admin/courses"); return done("Course saved.");
  }
  const { data, error } = await db().from("courses").insert(row).select("id").single(); if (error) return fail(dup(error, "That slug is already used."));
  await audit(s.user.id, "create", "course", data.id); revalidatePath("/admin/courses"); redirect(`/admin/courses/${data.id}`);
}
export async function addModule(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = z.object({ course_id: z.string().uuid(), title: z.string().trim().min(2).max(120) }).safeParse(obj(fd)); if (!p.success) return fail(firstIssue(p.error));
  const { count } = await db().from("course_modules").select("id", { count: "exact", head: true }).eq("course_id", p.data.course_id);
  const { error } = await db().from("course_modules").insert({ ...p.data, position: (count ?? 0) + 1 }); if (error) return fail("Could not add module.");
  await audit(s.user.id, "create", "course_module", p.data.course_id); revalidatePath(`/admin/courses/${p.data.course_id}`); return done("Module added.");
}
export async function addLesson(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = z.object({ module_id: z.string().uuid(), course_id: z.string().uuid(), title: z.string().trim().min(2).max(160), summary: z.string().trim().max(500).optional() }).safeParse(obj(fd)); if (!p.success) return fail(firstIssue(p.error));
  const { count } = await db().from("lessons").select("id", { count: "exact", head: true }).eq("module_id", p.data.module_id);
  const { error } = await db().from("lessons").insert({ module_id: p.data.module_id, title: p.data.title, summary: p.data.summary || null, position: (count ?? 0) + 1 }); if (error) return fail("Could not add lesson.");
  await audit(s.user.id, "create", "lesson", p.data.module_id); revalidatePath(`/admin/courses/${p.data.course_id}`); return done("Lesson added.");
}

// ---------------- Batches ----------------
const batchSchema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  name: z.string().trim().min(2).max(120), course_id: z.string().uuid(),
  teacher_id: z.string().uuid().optional().or(z.literal("")),
  mode: z.enum(["online", "offline", "hybrid"]), capacity: z.coerce.number().int().min(1).max(500),
  start_date: z.string().date(), end_date: z.string().date().optional().or(z.literal("")),
  status: z.enum(["planned", "active", "completed", "cancelled"]), timetable: z.string().max(1000).optional(),
});
export async function saveBatch(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = batchSchema.safeParse(obj(fd)); if (!p.success) return fail(firstIssue(p.error));
  const tt = parseTimetable(p.data.timetable ?? ""); if (typeof tt === "string") return fail(tt);
  const { id, teacher_id, end_date, timetable: _t, ...rest } = p.data;
  if (end_date && end_date < rest.start_date) return fail("End date must be after the start date.");
  const row = { ...rest, teacher_id: teacher_id || null, end_date: end_date || null, timetable: tt };
  if (id) {
    if (rest.capacity) { const { count } = await db().from("batch_students").select("student_id", { count: "exact", head: true }).eq("batch_id", id); if ((count ?? 0) > rest.capacity) return fail(`Capacity cannot be below the ${count} enrolled students.`); }
    const { error } = await db().from("batches").update(row).eq("id", id); if (error) return fail("Could not save batch.");
    await audit(s.user.id, "update", "batch", id); revalidatePath("/admin/batches"); return done("Batch saved.");
  }
  const { data, error } = await db().from("batches").insert(row).select("id").single(); if (error) return fail("Could not create batch.");
  await audit(s.user.id, "create", "batch", data.id); revalidatePath("/admin/batches"); redirect(`/admin/batches/${data.id}`);
}
export async function enrollStudent(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = z.object({ batch_id: z.string().uuid(), student_id: z.string().uuid() }).safeParse(obj(fd)); if (!p.success) return fail("Choose a student and a batch.");
  const { data: b } = await db().from("batches").select("capacity,status").eq("id", p.data.batch_id).single();
  if (!b || ["completed", "cancelled"].includes(b.status)) return fail("This batch is not open for enrolment.");
  const { count } = await db().from("batch_students").select("student_id", { count: "exact", head: true }).eq("batch_id", p.data.batch_id);
  if ((count ?? 0) >= b.capacity) return fail("This batch is full.");
  const { error } = await db().from("batch_students").insert(p.data); if (error) return fail(dup(error, "Student is already in this batch."));
  await audit(s.user.id, "enroll", "batch", p.data.batch_id, { student_id: p.data.student_id });
  revalidatePath(`/admin/batches/${p.data.batch_id}`); revalidatePath(`/admin/students/${p.data.student_id}`); return done("Student enrolled.");
}
export async function removeEnrollment(fd: FormData) {
  const s = await requireRole("admin");
  const p = z.object({ batch_id: z.string().uuid(), student_id: z.string().uuid() }).parse(obj(fd));
  await db().from("batch_students").delete().match(p);
  await audit(s.user.id, "unenroll", "batch", p.batch_id, { student_id: p.student_id });
  revalidatePath(`/admin/batches/${p.batch_id}`); revalidatePath(`/admin/students/${p.student_id}`);
}

// ---------------- Users (students / teachers) ----------------
export async function addStudent(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = newUser.extend({ date_of_birth: z.string().date().optional().or(z.literal("")), guardian_name: z.string().trim().max(100).optional(), whatsapp_number: z.string().trim().max(20).optional() }).safeParse(obj(fd));
  if (!p.success) return fail(firstIssue(p.error));
  const r = await createAccount(p.data, "student"); if ("error" in r) return fail(r.error!);
  const { data, error } = await db().from("students").insert({ profile_id: r.uid, date_of_birth: p.data.date_of_birth || null, guardian_name: p.data.guardian_name || null, whatsapp_number: p.data.whatsapp_number || null }).select("id").single();
  if (error) { await db().auth.admin.deleteUser(r.uid!); return fail("Could not create the student record."); }
  await audit(s.user.id, "create", "student", data.id); revalidatePath("/admin/students"); redirect(`/admin/students/${data.id}`);
}
export async function saveStudent(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = z.object({ id: z.string().uuid(), full_name: z.string().trim().min(2).max(100), phone: z.string().trim().max(20).optional(), date_of_birth: z.string().date().optional().or(z.literal("")), guardian_name: z.string().trim().max(100).optional(), whatsapp_number: z.string().trim().max(20).optional(), address: z.string().trim().max(300).optional(), status: z.enum(["active", "inactive", "alumni"]) }).safeParse(obj(fd));
  if (!p.success) return fail(firstIssue(p.error));
  const { data: st } = await db().from("students").select("profile_id").eq("id", p.data.id).single(); if (!st) return fail("Student not found.");
  await db().from("profiles").update({ full_name: p.data.full_name, phone: p.data.phone || null }).eq("id", st.profile_id);
  const { error } = await db().from("students").update({ date_of_birth: p.data.date_of_birth || null, guardian_name: p.data.guardian_name || null, whatsapp_number: p.data.whatsapp_number || null, address: p.data.address || null, status: p.data.status }).eq("id", p.data.id);
  if (error) return fail("Could not save student.");
  await audit(s.user.id, "update", "student", p.data.id); revalidatePath(`/admin/students/${p.data.id}`); return done("Student saved.");
}
/** Real deactivation: flag in profiles (checked by requireRole) AND an auth-level ban so existing sessions cannot refresh. */
export async function setAccountActive(fd: FormData) {
  const s = await requireRole("admin");
  const p = z.object({ profile_id: z.string().uuid(), active: z.enum(["true", "false"]), back: z.string().startsWith("/admin") }).parse(obj(fd));
  if (p.profile_id === s.user.id) return;                           // never lock yourself out
  const active = p.active === "true";
  await db().from("profiles").update({ is_active: active }).eq("id", p.profile_id);
  await db().auth.admin.updateUserById(p.profile_id, { ban_duration: active ? "none" : "876000h" });
  await audit(s.user.id, active ? "activate" : "deactivate", "profile", p.profile_id); revalidatePath(p.back);
}
export async function addTeacher(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = newUser.extend({ bio: z.string().trim().max(1000).optional(), qualifications: z.string().trim().max(300).optional() }).safeParse(obj(fd));
  if (!p.success) return fail(firstIssue(p.error));
  const r = await createAccount(p.data, "teacher"); if ("error" in r) return fail(r.error!);
  const { data, error } = await db().from("teachers").insert({ profile_id: r.uid, bio: p.data.bio || null, qualifications: p.data.qualifications || null }).select("id").single();
  if (error) { await db().auth.admin.deleteUser(r.uid!); return fail("Could not create the teacher record."); }
  await audit(s.user.id, "create", "teacher", data.id); revalidatePath("/admin/teachers"); redirect(`/admin/teachers/${data.id}`);
}
export async function saveTeacher(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = z.object({ id: z.string().uuid(), full_name: z.string().trim().min(2).max(100), phone: z.string().trim().max(20).optional(), bio: z.string().trim().max(1000).optional(), qualifications: z.string().trim().max(300).optional() }).safeParse(obj(fd));
  if (!p.success) return fail(firstIssue(p.error));
  const { data: t } = await db().from("teachers").select("profile_id").eq("id", p.data.id).single(); if (!t) return fail("Teacher not found.");
  await db().from("profiles").update({ full_name: p.data.full_name, phone: p.data.phone || null }).eq("id", t.profile_id);
  const { error } = await db().from("teachers").update({ bio: p.data.bio || null, qualifications: p.data.qualifications || null, public_profile: bool(fd.get("public_profile")), can_upload_materials: bool(fd.get("can_upload_materials")), can_grade: bool(fd.get("can_grade")) }).eq("id", p.data.id);
  if (error) return fail("Could not save teacher.");
  await audit(s.user.id, "update", "teacher", p.data.id, { perms: { upload: bool(fd.get("can_upload_materials")), grade: bool(fd.get("can_grade")) } });
  revalidatePath(`/admin/teachers/${p.data.id}`); return done("Teacher saved.");
}

// ---------------- Parents ----------------
export async function addParent(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = newUser.safeParse(obj(fd)); if (!p.success) return fail(firstIssue(p.error));
  const r = await createAccount(p.data, "parent"); if ("error" in r) return fail(r.error!);
  const { data, error } = await db().from("parents").insert({ profile_id: r.uid }).select("id").single();
  if (error) { await db().auth.admin.deleteUser(r.uid!); return fail("Could not create the parent record."); }
  await audit(s.user.id, "create", "parent", data.id); revalidatePath("/admin/parents"); redirect(`/admin/parents/${data.id}`);
}
export async function linkChild(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = z.object({ parent_id: z.string().uuid(), student_id: z.string().uuid(), relationship: z.string().trim().max(40).optional() }).safeParse(obj(fd)); if (!p.success) return fail("Choose a student.");
  const { error } = await db().from("parent_students").insert({ ...p.data, relationship: p.data.relationship || null }); if (error) return fail(dup(error, "Already linked."));
  await audit(s.user.id, "link_child", "parent", p.data.parent_id, { student_id: p.data.student_id }); revalidatePath(`/admin/parents/${p.data.parent_id}`); return done("Child linked.");
}
export async function unlinkChild(fd: FormData) {
  const s = await requireRole("admin"); const p = z.object({ parent_id: z.string().uuid(), student_id: z.string().uuid() }).parse(obj(fd));
  await db().from("parent_students").delete().match(p); await audit(s.user.id, "unlink_child", "parent", p.parent_id, { student_id: p.student_id }); revalidatePath(`/admin/parents/${p.parent_id}`);
}
