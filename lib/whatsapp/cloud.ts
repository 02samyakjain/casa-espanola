import "server-only";
import { WA_TEMPLATES, WA_LANG } from "./templates";
export const whatsappConfigured = () => !!(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN);
export type SendResult = { ok: true; id: string } | { ok: false; permanent: boolean; error: string };

/** Business-initiated messages MUST use an approved template. Anything not in the registry is refused here (never free text). */
export async function sendWhatsAppTemplate(toE164: string, template: string, payload: Record<string, any>): Promise<SendResult> {
  const t = WA_TEMPLATES[template]; if (!t) return { ok: false, permanent: true, error: `No WhatsApp template for "${template}"` };
  const params = t.params(payload);
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST", cache: "no-store", headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: toE164, type: "template", template: { name: t.name, language: { code: WA_LANG }, components: params.length ? [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }] : [] } }),
    });
    const j = await res.json().catch(() => ({}));
    if (res.ok && j?.messages?.[0]?.id) return { ok: true, id: j.messages[0].id };
    const msg = `${j?.error?.code ?? res.status}: ${j?.error?.message ?? "WhatsApp error"}`.slice(0, 300);
    return { ok: false, permanent: res.status >= 400 && res.status < 500 && res.status !== 429, error: msg };   // 4xx = bad number/template/consent: retrying cannot help
  } catch (e: any) { return { ok: false, permanent: false, error: `Network error: ${e?.message ?? e}`.slice(0, 300) }; }
}
