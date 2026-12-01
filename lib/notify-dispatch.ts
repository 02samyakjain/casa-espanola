import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { describe } from "@/lib/notification-text";
import { toE164 } from "@/lib/phone";
import { MAX_ATTEMPTS, nextStep } from "@/lib/retry";
import { academy } from "@/lib/academy";
import { renderEmail } from "@/lib/email/render";
import { sendEmail, emailConfigured } from "@/lib/email/resend";
import { sendWhatsAppTemplate, whatsappConfigured, type SendResult } from "@/lib/whatsapp/cloud";

const db = () => createAdminClient();
const LEASE_MIN = 10;
const RANK: Record<string, number> = { queued: 0, sent: 1, delivered: 2, read: 3 };

type Row = { id: string; user_id: string | null; lead_id: string | null; channel: "whatsapp" | "email"; template: string; payload: any; attempts: number; to_phone: string | null; to_email: string | null; created_at: string };

async function resolve(r: Row): Promise<{ to?: string; stop?: string }> {
  if (r.lead_id) {
    const { data: l } = await db().from("leads").select("phone,email,whatsapp_consent_at").eq("id", r.lead_id).maybeSingle();
    if (r.channel === "whatsapp") { if (!l?.whatsapp_consent_at) return { stop: "Lead has not consented to WhatsApp" }; const to = toE164(r.to_phone ?? l.phone); return to ? { to } : { stop: "Invalid phone number" }; }
    const to = r.to_email ?? l?.email; return to ? { to } : { stop: "No email address" };
  }
  const [{ data: pr }, { data: pf }, { data: st }] = await Promise.all([
    db().from("profiles").select("email,phone,is_active").eq("id", r.user_id!).maybeSingle(), db().from("notification_preferences").select("*").eq("user_id", r.user_id!).maybeSingle(),
    db().from("students").select("whatsapp_number").eq("profile_id", r.user_id!).maybeSingle(),
  ]);
  if (!pr?.is_active) return { stop: "Account inactive" };
  if (r.channel === "whatsapp") {    // consent is re-checked at SEND time, so withdrawing consent stops queued messages too
    if (!pf?.whatsapp_enabled || !pf.whatsapp_consent_at) return { stop: "WhatsApp consent withdrawn" };
    const to = toE164(st?.whatsapp_number || pr.phone); return to ? { to } : { stop: "No valid WhatsApp number" };
  }
  if (pf && pf.email_enabled === false) return { stop: "Email notifications disabled" };
  return pr.email ? { to: pr.email } : { stop: "No email address" };
}

/** Sends due WhatsApp/email rows. Channels without credentials are left queued (never faked as sent). */
export async function dispatchPending(limit = 25) {
  const channels = [whatsappConfigured() && "whatsapp", emailConfigured() && "email"].filter(Boolean) as string[];
  const out = { sent: 0, retried: 0, failed: 0, skipped: channels.length === 0 }; if (!channels.length) return out;
  const nowIso = new Date().toISOString();
  const { data: due } = await db().from("notifications").select("id").in("channel", channels).eq("status", "queued").lte("next_attempt_at", nowIso).lt("attempts", MAX_ATTEMPTS).order("next_attempt_at").limit(limit);
  for (const d of due ?? []) {
    // Lease: whoever pushes next_attempt_at forward wins, so two workers never send the same message.
    const { data: got } = await db().from("notifications").update({ next_attempt_at: new Date(Date.now() + LEASE_MIN * 60_000).toISOString() }).eq("id", d.id).eq("status", "queued").lte("next_attempt_at", new Date().toISOString()).select("*");
    if (!got?.length) continue; const row = got[0] as Row; const attempt = (row.attempts ?? 0) + 1;
    await db().from("notifications").update({ attempts: attempt }).eq("id", row.id);
    const rcpt = await resolve(row);
    if (!rcpt.to) { await db().from("notifications").update({ status: "failed", last_error: rcpt.stop }).eq("id", row.id); out.failed++; continue; }
    let res: SendResult;
    if (row.channel === "whatsapp") res = await sendWhatsAppTemplate(rcpt.to, row.template, row.payload ?? {});
    else { const d2 = describe(row.template, row.payload ?? {}); res = await sendEmail(rcpt.to, renderEmail({ title: d2.title, body: d2.body, href: d2.href, siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000", academy: academy.name })); }
    if (res.ok) { await db().from("notifications").update({ status: "sent", provider_message_id: res.id, sent_at: new Date().toISOString(), last_error: null }).eq("id", row.id); out.sent++; continue; }
    const step = nextStep(attempt, res.permanent);
    if (step.action === "fail") { await db().from("notifications").update({ status: "failed", last_error: res.error }).eq("id", row.id); out.failed++; await fallbackToEmail(row); }
    else { await db().from("notifications").update({ last_error: res.error, next_attempt_at: new Date(Date.now() + step.delayMin * 60_000).toISOString() }).eq("id", row.id); out.retried++; }
  }
  return out;
}

/** WhatsApp failed for good -> make sure the person still hears about it by email (in-app already exists for every event). */
export async function fallbackToEmail(row: { id: string; user_id: string | null; lead_id: string | null; channel: string; template: string; payload: any; created_at: string }) {
  if (row.channel !== "whatsapp") return;
  const t = new Date(row.created_at).getTime(); const win = [new Date(t - 120_000).toISOString(), new Date(t + 120_000).toISOString()];
  let q = db().from("notifications").select("id", { count: "exact", head: true }).eq("channel", "email").eq("template", row.template).gte("created_at", win[0]).lte("created_at", win[1]);
  q = row.user_id ? q.eq("user_id", row.user_id) : q.eq("lead_id", row.lead_id!);
  const { count } = await q; if (count) return;      // an email for this same event is already queued/sent
  await db().from("notifications").upsert({ user_id: row.user_id, lead_id: row.lead_id, channel: "email", template: row.template, payload: row.payload, status: "queued", dedupe_key: `fb:${row.id}` }, { onConflict: "dedupe_key", ignoreDuplicates: true });
}
/** Delivery receipts from Meta. Statuses can arrive out of order, so only move forward. */
export async function applyDeliveryStatus(wamid: string, status: string, error?: string) {
  const { data: r } = await db().from("notifications").select("id,user_id,lead_id,channel,template,payload,status,created_at").eq("provider_message_id", wamid).maybeSingle(); if (!r) return;
  if (status === "failed") { if (r.status === "delivered" || r.status === "read" || r.status === "failed") return; await db().from("notifications").update({ status: "failed", last_error: (error ?? "Delivery failed").slice(0, 300) }).eq("id", r.id); await fallbackToEmail(r); return; }
  if (status in RANK && RANK[status] > (RANK[r.status] ?? 0)) await db().from("notifications").update({ status, ...(status === "read" ? { read_at: new Date().toISOString() } : {}) }).eq("id", r.id);
}
