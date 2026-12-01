"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { audit } from "@/lib/audit";
import { fail, done, type ActionState } from "@/lib/action-state";
import { toE164 } from "@/lib/phone";

/** Only the account holder can opt in or out. Opting in records a timestamp; opting out clears it. Admins cannot grant consent for someone. */
export async function savePreferences(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await getSession(); if (!s?.profile?.is_active) return fail("Please log in again.");
  const p = z.object({ phone: z.string().trim().max(25).optional() }).parse(Object.fromEntries(fd)); const wantWa = fd.get("whatsapp") === "on", wantEmail = fd.get("email") === "on";
  const supabase = await createClient();   // RLS: own profile + own preferences only
  const [{ data: prof }, { data: pref }, { data: st }] = await Promise.all([supabase.from("profiles").select("phone").eq("id", s.user.id).single(), supabase.from("notification_preferences").select("*").eq("user_id", s.user.id).maybeSingle(), supabase.from("students").select("whatsapp_number").eq("profile_id", s.user.id).maybeSingle()]);
  const phone = p.phone ? p.phone : prof?.phone ?? ""; if (p.phone && !toE164(p.phone)) return fail("Enter a valid phone number with country code, e.g. +91 98765 43210.");
  if (wantWa && !toE164(st?.whatsapp_number || phone)) return fail("Add your WhatsApp number to turn on WhatsApp messages.");
  if (p.phone !== undefined && p.phone !== (prof?.phone ?? "")) { const { error } = await supabase.from("profiles").update({ phone: p.phone || null }).eq("id", s.user.id); if (error) return fail("Could not save your phone number."); }
  const consentAt = wantWa ? (pref?.whatsapp_consent_at ?? new Date().toISOString()) : null;
  const { error } = await supabase.from("notification_preferences").upsert({ user_id: s.user.id, whatsapp_enabled: wantWa, whatsapp_consent_at: consentAt, email_enabled: wantEmail, in_app_enabled: true }, { onConflict: "user_id" });
  if (error) return fail("Could not save your preferences.");
  if (!!pref?.whatsapp_enabled !== wantWa) await audit(s.user.id, wantWa ? "whatsapp_consent_given" : "whatsapp_consent_withdrawn", "notification_preferences", s.user.id);
  revalidatePath("/settings/notifications"); return done(wantWa ? "Saved. You will receive WhatsApp messages." : "Saved.");
}
