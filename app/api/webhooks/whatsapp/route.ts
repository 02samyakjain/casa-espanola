import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyWebhookSignature } from "@/lib/payments/signature";
import { applyDeliveryStatus } from "@/lib/notify-dispatch";
import { notify, adminUserIds } from "@/lib/notify";
import { phoneKey } from "@/lib/phone";
import { audit } from "@/lib/audit";

/** Meta endpoint verification handshake. */
export async function GET(req: Request) {
  const u = new URL(req.url); const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === token) return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
  return new Response("Forbidden", { status: 403 });
}
const STOP = /^\s*(stop|unsubscribe|cancel|opt\s*out)\s*[.!]*\s*$/i;
/** Delivery receipts, STOP opt-outs and inbound messages (which become leads). Signed with the app secret (X-Hub-Signature-256). */
export async function POST(req: Request) {
  const secret = process.env.WHATSAPP_APP_SECRET; if (!secret) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  const raw = await req.text(); const sig = (req.headers.get("x-hub-signature-256") ?? "").replace(/^sha256=/, "");
  if (!verifyWebhookSignature(raw, sig, secret)) return NextResponse.json({ error: "Bad signature" }, { status: 400 });
  let body: any; try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }
  const db = createAdminClient();
  try {
    for (const e of body.entry ?? []) for (const ch of e.changes ?? []) {
      const v = ch.value ?? {};
      for (const st of v.statuses ?? []) await applyDeliveryStatus(st.id, st.status, st.errors?.[0] ? `${st.errors[0].code}: ${st.errors[0].title}` : undefined);
      for (const m of v.messages ?? []) {
        const evt = `wa:${m.id}`; const { data: seen } = await db.from("webhook_events").select("event_id").eq("event_id", evt).maybeSingle(); if (seen) continue;
        const from = String(m.from ?? ""); const key = phoneKey(from); const text = String(m.text?.body ?? `[${m.type ?? "message"}]`);
        if (key.length === 10) {
          if (STOP.test(text)) await withdrawConsent(key);
          else await captureLead(key, from, text, v.contacts?.[0]?.profile?.name);
        }
        await db.from("webhook_events").insert({ event_id: evt, provider: "whatsapp", payload: { from_key: key, type: m.type } });   // no message bodies stored
      }
    }
    return NextResponse.json({ ok: true });
  } catch (err) { await audit("system", "webhook_error", "whatsapp", undefined, { error: String(err) }); return NextResponse.json({ error: "Processing failed" }, { status: 500 }); }
}

/** Phone numbers are stored as typed, so match on the last 10 digits. STOP is rare; a scan is fine at academy scale. */
async function usersByPhone(key: string) {
  const db = createAdminClient(); const [{ data: p }, { data: s }] = await Promise.all([db.from("profiles").select("id,phone").not("phone", "is", null).limit(5000), db.from("students").select("profile_id,whatsapp_number").not("whatsapp_number", "is", null).limit(5000)]);
  return [...new Set([...(p ?? []).filter((x) => phoneKey(x.phone) === key).map((x) => x.id), ...(s ?? []).filter((x) => phoneKey(x.whatsapp_number) === key).map((x) => x.profile_id)])] as string[];
}
async function withdrawConsent(key: string) {
  const db = createAdminClient(); const users = await usersByPhone(key);
  for (const id of users) { await db.from("notification_preferences").upsert({ user_id: id, whatsapp_enabled: false, whatsapp_consent_at: null }, { onConflict: "user_id" }); await audit(id, "whatsapp_consent_withdrawn", "notification_preferences", id, { via: "STOP reply" }); }
  await db.from("leads").update({ whatsapp_consent_at: null }).eq("phone_normalized", key);
}
async function captureLead(key: string, from: string, text: string, name?: string) {
  const db = createAdminClient(); if ((await usersByPhone(key)).length) return;          // an existing student/parent/teacher, not an enquiry
  const { data: open } = await db.from("leads").select("id").eq("phone_normalized", key).not("stage", "in", "(converted,lost)").maybeSingle();
  let id = open?.id as string | undefined; let created = false;
  if (!id) { const { data, error } = await db.from("leads").insert({ name: (name || "WhatsApp contact").slice(0, 100), phone: `+${from}`, source: "whatsapp", stage: "new", whatsapp_consent_at: new Date().toISOString() }).select("id").single(); if (error || !data) return; id = data.id; created = true; }
  else await db.from("leads").update({ whatsapp_consent_at: new Date().toISOString() }).eq("id", id);   // they messaged us first, so we may reply on WhatsApp
  await db.from("lead_activities").insert({ lead_id: id, kind: "whatsapp_inbound", detail: text.slice(0, 300) });
  if (created) await notify(await adminUserIds(), "new_enquiry", { name: name || "WhatsApp contact", source: "whatsapp", lead_id: id }, { dedupe: `lead:${id}` });
}
