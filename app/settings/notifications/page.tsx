import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, ROLE_HOME } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/forms/action-form";
import { Field, Check } from "@/components/forms/fields";
import { savePreferences } from "@/lib/actions-prefs";
export const metadata: Metadata = { title: "Notification settings" };
export const dynamic = "force-dynamic";
export default async function NotificationSettings() {
  const s = await getSession(); if (!s) redirect("/login?next=/settings/notifications");
  const supabase = await createClient();
  const [{ data: pref }, { data: prof }] = await Promise.all([supabase.from("notification_preferences").select("*").eq("user_id", s.user.id).maybeSingle(), supabase.from("profiles").select("phone,email").eq("id", s.user.id).single()]);
  return (<main className="mx-auto max-w-xl px-4 py-10"><div className="mb-4 flex items-center justify-between"><h1 className="text-3xl font-bold">Notification settings</h1><Link className="text-sm text-brand underline" href={s.primaryRole ? ROLE_HOME[s.primaryRole] : "/"}>Back</Link></div>
    <ActionForm action={savePreferences} submit="Save settings" className="space-y-5 rounded-xl bg-white p-6">
      <p className="text-sm text-navy/70">In-app notifications are always on. Choose where else you want updates about classes, homework, fees, results and announcements.</p>
      <Field label="WhatsApp / mobile number (with country code)" name="phone" type="tel" defaultValue={prof?.phone ?? ""} placeholder="+91 98765 43210" />
      <div className="space-y-2 rounded-lg bg-ivory p-4"><Check label="Send me updates on WhatsApp" name="whatsapp" defaultChecked={!!pref?.whatsapp_enabled} />
        <p className="text-xs text-navy/70">I agree to receive class, homework, fee, result and announcement messages from Casa Española on WhatsApp at this number. I can reply STOP at any time or untick this box to withdraw.{pref?.whatsapp_consent_at && ` Consent recorded ${pref.whatsapp_consent_at.slice(0, 10)}.`}</p></div>
      <Check label={`Send me updates by email (${prof?.email ?? ""})`} name="email" defaultChecked={pref?.email_enabled ?? true} /></ActionForm></main>);
}
