"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { fail, done, type ActionState } from "@/lib/action-state";
import { newUser, createAccount } from "@/lib/server/accounts";
import { notifyLead } from "@/lib/notify";
import { phoneKey } from "@/lib/phone";
import { STAGES, SOURCES } from "@/lib/crm";

const db = () => createAdminClient();
const obj = (fd: FormData) => Object.fromEntries(fd);
const uuid = z.string().uuid();
const issue = (e: z.ZodError) => `${e.issues[0]?.path.join(".") || "Form"}: ${e.issues[0]?.message}`;
const bust = (id?: string) => { revalidatePath("/admin/leads"); revalidatePath("/admin"); revalidatePath("/admin/demos"); if (id) revalidatePath(`/admin/leads/${id}`); };
const log = (lead_id: string, actor_id: string, kind: string, detail?: string) => db().from("lead_activities").insert({ lead_id, actor_id, kind, detail: detail?.slice(0, 500) ?? null });

const leadFields = z.object({
  name: z.string().trim().min(2).max(100), phone: z.string().trim().regex(/^[+\d][\d\s\-()]{7,19}$/, "Enter a valid phone number"),
  email: z.string().trim().email().max(200).optional().or(z.literal("")), interested_course: z.enum(["A1", "A2", "B1", "B2"]).optional().or(z.literal("")),
  preferred_mode: z.enum(["online", "offline", "hybrid"]).optional().or(z.literal("")), source: z.enum(SOURCES), notes: z.string().trim().max(2000).optional(),
});
async function duplicateOf(phone: string, exceptId?: string) {
  let q = db().from("leads").select("id,name,stage").eq("phone_normalized", phoneKey(phone)).not("stage", "in", "(converted,lost)"); if (exceptId) q = q.neq("id", exceptId);
  return (await q.maybeSingle()).data;
}
async function existingUserWithPhone(phone: string) {
  const k = phoneKey(phone); const { data } = await db().from("profiles").select("full_name,phone").not("phone", "is", null).limit(5000);
  return (data ?? []).find((p) => phoneKey(p.phone) === k);
}
export async function createLead(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = leadFields.extend({ follow_up_on: z.string().date().optional().or(z.literal("")) }).safeParse(obj(fd)); if (!p.success) return fail(issue(p.error));
  const dup = await duplicateOf(p.data.phone); if (dup) return fail(`This number already belongs to an open lead: ${dup.name} (${dup.stage.replace("_", " ")}). Open that lead instead.`);
  const u = await existingUserWithPhone(p.data.phone); if (u) return fail(`This number is already registered to ${u.full_name}.`);
  const { data, error } = await db().from("leads").insert({ name: p.data.name, phone: p.data.phone, email: p.data.email || null, interested_course: p.data.interested_course || null, preferred_mode: p.data.preferred_mode || null, source: p.data.source, notes: p.data.notes || null, follow_up_on: p.data.follow_up_on || null, assigned_to: s.user.id, whatsapp_consent_at: fd.get("whatsapp_consent") === "on" ? new Date().toISOString() : null }).select("id").single();
  if (error) return fail(error.code === "23505" ? "A lead with this phone number already exists." : "Could not create the lead.");
  await log(data.id, s.user.id, "created", `Added manually (${p.data.source})`); await audit(s.user.id, "create", "lead", data.id); bust(); redirect(`/admin/leads/${data.id}`);
}
export async function updateLead(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = leadFields.extend({ id: uuid }).safeParse(obj(fd)); if (!p.success) return fail(issue(p.error));
  const dup = await duplicateOf(p.data.phone, p.data.id); if (dup) return fail(`That number belongs to another open lead: ${dup.name}.`);
  const { id, ...v } = p.data; const consent = fd.get("whatsapp_consent") === "on";
  const { data: cur } = await db().from("leads").select("whatsapp_consent_at").eq("id", id).single();
  const { error } = await db().from("leads").update({ ...v, email: v.email || null, interested_course: v.interested_course || null, preferred_mode: v.preferred_mode || null, notes: v.notes || null, whatsapp_consent_at: consent ? (cur?.whatsapp_consent_at ?? new Date().toISOString()) : null }).eq("id", id);
  if (error) return fail("Could not save."); await log(id, s.user.id, "edited", "Details updated"); bust(id); return done("Saved.");
}
export async function setLeadStage(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = z.object({ id: uuid, stage: z.enum(STAGES), note: z.string().trim().max(500).optional() }).safeParse(obj(fd)); if (!p.success) return fail(issue(p.error));
  if (p.data.stage === "converted") return fail("Use “Convert to student” so an account is created.");
  const { data: cur } = await db().from("leads").select("stage").eq("id", p.data.id).single(); if (!cur) return fail("Lead not found.");
  if (cur.stage === "converted") return fail("This lead is already a student.");
  if (p.data.stage === "lost" && !p.data.note) return fail("Say why the lead was lost.");
  if (cur.stage === p.data.stage) return fail("The lead is already in that stage.");
  await db().from("leads").update({ stage: p.data.stage, ...(p.data.stage === "lost" ? { follow_up_on: null } : {}) }).eq("id", p.data.id);
  await log(p.data.id, s.user.id, "stage_change", `${cur.stage} → ${p.data.stage}${p.data.note ? `: ${p.data.note}` : ""}`); bust(p.data.id); return done("Stage updated.");
}
export async function assignLead(fd: FormData) {
  const s = await requireRole("admin"); const p = z.object({ id: uuid, assigned_to: uuid.optional().or(z.literal("")) }).parse(obj(fd));
  if (p.assigned_to) { const { data } = await db().from("user_roles").select("user_id").eq("user_id", p.assigned_to).eq("role", "admin").maybeSingle(); if (!data) return; }   // staff only
  await db().from("leads").update({ assigned_to: p.assigned_to || null }).eq("id", p.id); await log(p.id, s.user.id, "assigned", p.assigned_to ? "Assigned to staff" : "Unassigned"); bust(p.id);
}
export async function setFollowUp(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin"); const p = z.object({ id: uuid, follow_up_on: z.string().date().optional().or(z.literal("")), note: z.string().trim().max(300).optional() }).safeParse(obj(fd)); if (!p.success) return fail(issue(p.error));
  await db().from("leads").update({ follow_up_on: p.data.follow_up_on || null }).eq("id", p.data.id);
  await log(p.data.id, s.user.id, "follow_up", p.data.follow_up_on ? `Follow-up set for ${p.data.follow_up_on}${p.data.note ? `: ${p.data.note}` : ""}` : "Follow-up cleared"); bust(p.data.id); return done("Follow-up saved.");
}
export async function addLeadNote(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin"); const p = z.object({ id: uuid, kind: z.enum(["note", "call", "whatsapp", "email", "visit"]), detail: z.string().trim().min(2, "Write something").max(500) }).safeParse(obj(fd)); if (!p.success) return fail(issue(p.error));
  await log(p.data.id, s.user.id, p.data.kind, p.data.detail);
  await db().from("leads").update({ stage: "contacted" }).eq("id", p.data.id).eq("stage", "new");       // first real contact moves a new lead on
  bust(p.data.id); return done("Logged.");
}
/** Creates the student account, links it to the lead, optionally enrols in a batch, and closes the lead as converted. */
export async function convertLead(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = z.object({ id: uuid, email: newUser.shape.email, password: newUser.shape.password, batch_id: uuid.optional().or(z.literal("")) }).safeParse(obj(fd)); if (!p.success) return fail(issue(p.error));
  const { data: lead } = await db().from("leads").select("*").eq("id", p.data.id).maybeSingle(); if (!lead) return fail("Lead not found.");
  if (lead.stage === "converted" || lead.converted_student_id) return fail("This lead has already been converted.");
  if (lead.stage === "lost") return fail("Reopen the lead (set another stage) before converting.");
  let batch: any = null; if (p.data.batch_id) { const { data: b } = await db().from("batches").select("id,capacity,status").eq("id", p.data.batch_id).single(); const { count } = await db().from("batch_students").select("student_id", { count: "exact", head: true }).eq("batch_id", p.data.batch_id);
    if (!b || ["completed", "cancelled"].includes(b.status)) return fail("That batch is not open."); if ((count ?? 0) >= b.capacity) return fail("That batch is full."); batch = b; }
  const r = await createAccount({ full_name: lead.name, email: p.data.email, phone: lead.phone, password: p.data.password }, "student"); if ("error" in r) return fail(r.error!);
  const { data: st, error } = await db().from("students").insert({ profile_id: r.uid, lead_id: lead.id, whatsapp_number: lead.phone }).select("id").single();
  if (error) { await db().auth.admin.deleteUser(r.uid!); return fail("Could not create the student record."); }
  if (batch) await db().from("batch_students").insert({ batch_id: batch.id, student_id: st.id });
  await db().from("leads").update({ stage: "converted", converted_student_id: st.id, follow_up_on: null }).eq("id", lead.id);
  await log(lead.id, s.user.id, "converted", `Student account created${batch ? " and enrolled in a batch" : ""}`); await audit(s.user.id, "convert", "lead", lead.id, { student_id: st.id }); bust(lead.id); redirect(`/admin/students/${st.id}`);
}

// ---------------- Demo bookings ----------------
export async function decideDemo(fd: FormData) {
  const s = await requireRole("admin");
  const p = z.object({ id: uuid, action: z.enum(["confirm", "complete", "no_show", "cancel"]), meeting_url: z.string().trim().max(300).optional() }).parse(obj(fd));
  const { data: d } = await db().from("demo_bookings").select("*").eq("id", p.id).maybeSingle(); if (!d) return;
  const ok = { confirm: ["requested"], complete: ["confirmed", "requested"], no_show: ["confirmed", "requested"], cancel: ["requested", "confirmed"] }[p.action]; if (!ok.includes(d.status)) return;
  const status = { confirm: "confirmed", complete: "completed", no_show: "no_show", cancel: "cancelled" }[p.action];
  let url: string | null = null; if (p.action === "confirm" && p.meeting_url) { if (!/^https:\/\//.test(p.meeting_url)) return; url = p.meeting_url; }
  await db().from("demo_bookings").update({ status, ...(p.action === "confirm" ? { confirmed_at: new Date().toISOString(), meeting_url: url } : {}) }).eq("id", p.id);
  if (d.lead_id) {
    await log(d.lead_id, s.user.id, `demo_${status}`, `Demo ${status.replace("_", " ")}`);
    if (p.action === "confirm") { await db().from("leads").update({ stage: "demo_booked" }).eq("id", d.lead_id).in("stage", ["new", "contacted"]); await notifyLead(d.lead_id, "demo_confirmed", { name: d.name, starts_at: d.preferred_at, where: url ?? "Casa Española classroom" }, `demo:${d.id}:confirmed`); }
    if (p.action === "complete") await db().from("leads").update({ stage: "demo_completed" }).eq("id", d.lead_id).in("stage", ["new", "contacted", "demo_booked"]);
  }
  await audit(s.user.id, `demo_${status}`, "demo_booking", p.id); bust(d.lead_id ?? undefined);
}
