import "server-only";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { WA_TEMPLATES } from "@/lib/whatsapp/templates";
import { toE164 } from "@/lib/phone";
import { dispatchPending } from "@/lib/notify-dispatch";

const db = () => createAdminClient();
/** Events a linked parent should also hear about. */
const PARENT_COPY = new Set(["fee_reminder", "payment_success", "certificate_issued", "exam_results", "homework_deadline"]);
const kick = () => { try { after(() => { void dispatchPending(25); }); } catch { /* not inside a request: the cron sweep will send it */ } };

/** Creates the in-app notification (always) plus WhatsApp/email rows the recipient has opted into. Idempotent when `dedupe` is given. */
export async function notify(userIds: string[], template: string, payload: Record<string, unknown> = {}, opts: { dedupe?: string; parents?: boolean } = {}) {
  let ids = [...new Set(userIds.filter(Boolean))]; if (!ids.length) return 0;
  if (opts.parents ?? PARENT_COPY.has(template)) {
    const { data: sts } = await db().from("students").select("id").in("profile_id", ids);
    if (sts?.length) { const { data: ps } = await db().from("parent_students").select("parents:parent_id(profile_id)").in("student_id", sts.map((s) => s.id)); ids = [...new Set([...ids, ...(ps ?? []).map((r: any) => r.parents?.profile_id).filter(Boolean)])]; }
  }
  const [{ data: prefs }, { data: profs }, { data: studs }] = await Promise.all([
    db().from("notification_preferences").select("user_id,whatsapp_enabled,whatsapp_consent_at,email_enabled").in("user_id", ids),
    db().from("profiles").select("id,email,phone,is_active").in("id", ids), db().from("students").select("profile_id,whatsapp_number").in("profile_id", ids)]);
  const pf = new Map((prefs ?? []).map((p) => [p.user_id, p])), wa = new Map((studs ?? []).map((s) => [s.profile_id, s.whatsapp_number]));
  const rows: any[] = []; const key = (uid: string, ch: string) => (opts.dedupe ? `${opts.dedupe}:${uid}:${ch}` : null);
  for (const p of profs ?? []) {
    if (!p.is_active) continue; const pref = pf.get(p.id);
    rows.push({ user_id: p.id, channel: "in_app", template, payload, status: "delivered", dedupe_key: key(p.id, "in_app") });
    if ((pref?.email_enabled ?? true) && p.email) rows.push({ user_id: p.id, channel: "email", template, payload, status: "queued", dedupe_key: key(p.id, "email") });
    if (WA_TEMPLATES[template] && pref?.whatsapp_enabled && pref.whatsapp_consent_at && toE164(wa.get(p.id) || p.phone)) rows.push({ user_id: p.id, channel: "whatsapp", template, payload, status: "queued", dedupe_key: key(p.id, "whatsapp") });   // consent AND a registered template are both required
  }
  if (!rows.length) return 0;
  await db().from("notifications").upsert(rows, { onConflict: "dedupe_key", ignoreDuplicates: true }); kick(); return rows.length;
}
/** Back-compat name used across earlier stages: now fans out to the user's opted-in channels. */
export const queueInApp = (userIds: string[], template: string, payload: Record<string, unknown>, dedupe?: string) => notify(userIds, template, payload, { dedupe });

/** Messages to a lead (not a user). WhatsApp only with the consent captured on the enquiry form or by their own inbound message. */
export async function notifyLead(leadId: string, template: string, payload: Record<string, unknown>, dedupe?: string) {
  const { data: l } = await db().from("leads").select("phone,email,whatsapp_consent_at").eq("id", leadId).maybeSingle(); if (!l) return 0;
  const rows: any[] = [];
  if (l.email) rows.push({ lead_id: leadId, channel: "email", template, payload, status: "queued", to_email: l.email, dedupe_key: dedupe ? `${dedupe}:email` : null });
  if (WA_TEMPLATES[template] && l.whatsapp_consent_at && toE164(l.phone)) rows.push({ lead_id: leadId, channel: "whatsapp", template, payload, status: "queued", to_phone: l.phone, dedupe_key: dedupe ? `${dedupe}:whatsapp` : null });
  if (!rows.length) return 0; await db().from("notifications").upsert(rows, { onConflict: "dedupe_key", ignoreDuplicates: true }); kick(); return rows.length;
}
export async function batchStudentUserIds(batchId: string): Promise<string[]> {
  const { data } = await db().from("batch_students").select("students:student_id(profile_id)").eq("batch_id", batchId);
  return (data ?? []).map((r: any) => r.students?.profile_id).filter(Boolean);
}
export async function adminUserIds(): Promise<string[]> {
  const { data } = await db().from("user_roles").select("user_id,profiles:user_id(is_active)").eq("role", "admin");
  return (data ?? []).filter((r: any) => r.profiles?.is_active).map((r) => r.user_id);
}
