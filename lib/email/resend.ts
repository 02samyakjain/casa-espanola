import "server-only";
import type { SendResult } from "@/lib/whatsapp/cloud";
export const emailConfigured = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
export async function sendEmail(to: string, m: { subject: string; html: string; text: string }): Promise<SendResult> {
  try {
    const res = await fetch("https://api.resend.com/emails", { method: "POST", cache: "no-store", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject: m.subject, html: m.html, text: m.text }) });
    const j = await res.json().catch(() => ({}));
    if (res.ok && j?.id) return { ok: true, id: j.id };
    return { ok: false, permanent: res.status >= 400 && res.status < 500 && res.status !== 429, error: `${res.status}: ${j?.message ?? "Email error"}`.slice(0, 300) };
  } catch (e: any) { return { ok: false, permanent: false, error: `Network error: ${e?.message ?? e}`.slice(0, 300) }; }
}
