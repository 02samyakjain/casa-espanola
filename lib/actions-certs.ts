"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { queueInApp } from "@/lib/notify";
import { generateCertificatePdf } from "@/lib/certificate-pdf";

const db = () => createAdminClient(); const uuid = z.string().uuid();
const bust = (b: string) => { revalidatePath("/admin/certificates"); revalidatePath("/student/certificates"); revalidatePath("/parent"); void b; };

/** Course completion is a recorded, admin-made decision (batch_students.completed_at). Certificates cannot exist without it. */
export async function markCompleted(fd: FormData) {
  const s = await requireRole("admin"); const p = z.object({ batch_id: uuid, student_id: uuid.optional() }).parse(Object.fromEntries(fd));
  let q = db().from("batch_students").update({ completed_at: new Date().toISOString() }).eq("batch_id", p.batch_id).is("completed_at", null); if (p.student_id) q = q.eq("student_id", p.student_id);
  await q; await audit(s.user.id, "mark_completed", "batch", p.batch_id, { student_id: p.student_id ?? "all" }); bust(p.batch_id);
}
export async function createCertificate(fd: FormData) {
  const s = await requireRole("admin"); const p = z.object({ batch_id: uuid, student_id: uuid }).parse(Object.fromEntries(fd));
  const { data: bs } = await db().from("batch_students").select("completed_at,batches:batch_id(courses:course_id(level))").eq("batch_id", p.batch_id).eq("student_id", p.student_id).maybeSingle();
  if (!bs?.completed_at) return;                                                      // completion required
  const level = (bs as any).batches?.courses?.level; if (!level) return;
  const { data } = await db().from("certificates").insert({ student_id: p.student_id, batch_id: p.batch_id, level, completion_date: bs.completed_at.slice(0, 10) }).select("id").single();   // unique(student_id, batch_id)
  if (data) await audit(s.user.id, "create", "certificate", data.id); bust(p.batch_id);
}
/** Approval generates the PDF, stores it privately and only then makes the certificate visible/verifiable. */
export async function approveCertificate(fd: FormData) {
  const s = await requireRole("admin"); const id = uuid.parse(fd.get("id"));
  const { data: c } = await db().from("certificates").select("id,level,completion_date,certificate_no,approved_at,batch_id,students:student_id(profile_id,profiles:profile_id(full_name)),batches:batch_id(courses:course_id(name))").eq("id", id).maybeSingle();
  if (!c || c.approved_at) return;
  const verifyUrl = `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/verify/${c.certificate_no}`;
  const pdf = await generateCertificatePdf({ studentName: (c as any).students.profiles.full_name, level: c.level, courseName: (c as any).batches?.courses?.name ?? "Spanish", completionDate: c.completion_date, number: c.certificate_no, verifyUrl });
  const path = `${c.id}.pdf`; const up = await db().storage.from("certificates").upload(path, pdf, { contentType: "application/pdf", upsert: true }); if (up.error) return;
  await db().from("certificates").update({ approved_by: s.user.id, approved_at: new Date().toISOString(), pdf_path: path }).eq("id", id).is("approved_at", null);
  await queueInApp([(c as any).students.profile_id], "certificate_issued", { level: c.level, certificate_id: id });
  await audit(s.user.id, "approve", "certificate", id); bust(c.batch_id);
}
export async function revokeCertificate(fd: FormData) {
  const s = await requireRole("admin"); const p = z.object({ id: uuid, reason: z.string().trim().min(3).max(300) }).safeParse(Object.fromEntries(fd)); if (!p.success) return;
  await db().from("certificates").update({ revoked_at: new Date().toISOString(), revoke_reason: p.data.reason }).eq("id", p.data.id).is("revoked_at", null);
  await audit(s.user.id, "revoke", "certificate", p.data.id, { reason: p.data.reason }); bust("");
}
