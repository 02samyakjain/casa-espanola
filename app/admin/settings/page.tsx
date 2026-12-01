import { existsSync } from "node:fs";
import { join } from "node:path";
import { requireRole } from "@/lib/permissions";
import { getSetting } from "@/lib/settings";
import { setSelfVerify } from "@/lib/actions-settings";
import { Button } from "@/components/ui/button";
const has = (...k: string[]) => k.every((x) => !!process.env[x]);
type Item = { name: string; vars: string[]; ok: boolean; why: string; note?: string };
export default async function Settings() {
  await requireRole("admin"); const selfVerify = (await getSetting("allow_self_verify")) === "true"; const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://YOUR-DOMAIN";
  const items: Item[] = [
    { name: "Supabase", vars: ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"], ok: has("NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"), why: "Database, login, file storage" },
    { name: "Site URL", vars: ["NEXT_PUBLIC_SITE_URL"], ok: has("NEXT_PUBLIC_SITE_URL"), why: "Links in emails, QR codes on certificates, password-reset redirects" },
    { name: "Razorpay payments", vars: ["NEXT_PUBLIC_RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"], ok: has("NEXT_PUBLIC_RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"), why: "Online fee payment (UPI/cards)" },
    { name: "Razorpay webhook", vars: ["RAZORPAY_WEBHOOK_SECRET"], ok: has("RAZORPAY_WEBHOOK_SECRET"), why: "Confirms payments even if the student closes the page", note: `Webhook URL: ${site}/api/webhooks/razorpay` },
    { name: "WhatsApp sending", vars: ["WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ACCESS_TOKEN"], ok: has("WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ACCESS_TOKEN"), why: "Template notifications. Templates must be approved by Meta first (docs/WHATSAPP_TEMPLATES.md)" },
    { name: "WhatsApp webhook", vars: ["WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN"], ok: has("WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN"), why: "Delivery status, STOP opt-outs, inbound enquiries → leads", note: `Callback URL: ${site}/api/webhooks/whatsapp` },
    { name: "Email (Resend)", vars: ["RESEND_API_KEY", "EMAIL_FROM"], ok: has("RESEND_API_KEY", "EMAIL_FROM"), why: "Email notifications. Verify your sending domain in Resend" },
    { name: "Scheduled jobs", vars: ["CRON_SECRET"], ok: has("CRON_SECRET"), why: "Fee/homework/class/follow-up reminders, retries, closing abandoned exams" },
    { name: "Academy details", vars: ["ACADEMY_NAME", "ACADEMY_ADDRESS", "ACADEMY_PHONE"], ok: has("ACADEMY_ADDRESS", "ACADEMY_PHONE"), why: "Printed on receipts and certificates" },
    { name: "Certificate signature", vars: ["public/signature.png", "CERT_SIGNATORY_NAME"], ok: existsSync(join(process.cwd(), "public", "signature.png")) && has("CERT_SIGNATORY_NAME"), why: "Signature image and name on certificates" },
  ];
  return (<div className="space-y-4"><h1 className="text-3xl font-bold">Settings &amp; configuration</h1><p className="text-sm text-navy/70">Values are never shown here. Set them in your hosting environment (Vercel → Settings → Environment Variables) and redeploy.</p>
    <section className="rounded-xl bg-white p-4 text-sm"><b className="text-navy">Manual payment verification</b><p className="mt-1 text-navy/70">Currently: {selfVerify ? "the same admin may record AND verify a payment (single-admin mode)." : "a payment must be verified by a different admin than the one who recorded it (recommended)."}</p><form action={setSelfVerify} className="mt-2"><input type="hidden" name="allow" value={String(!selfVerify)} /><Button size="sm" variant="outline">{selfVerify ? "Require a second admin" : "Allow single-admin mode"}</Button></form></section>
    <ul className="space-y-3">{items.map((i) => <li key={i.name} className="rounded-xl bg-white p-4 text-sm"><div className="flex justify-between gap-2"><b className="text-navy">{i.name}</b><span className={i.ok ? "font-semibold text-green-700" : "font-semibold text-rojo"}>{i.ok ? "✔ Configured" : "✖ Needs setup"}</span></div><p className="text-navy/70">{i.why}</p><p className="mt-1 font-mono text-xs text-navy/50">{i.vars.join(" · ")}</p>{i.note && <p className="mt-1 text-xs text-navy/70">{i.note}</p>}</li>)}</ul></div>);
}
