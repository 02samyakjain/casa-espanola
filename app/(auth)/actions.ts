"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSession, ROLE_HOME } from "@/lib/permissions";
import { rateLimit } from "@/lib/rate-limit";
import { headers } from "next/headers";

export type FormState = { error?: string; notice?: string } | undefined;

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(8) });
export async function signIn(_: FormState, fd: FormData): Promise<FormState> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "unknown";
  if (!await rateLimit(`login:${ip}`, 10, 10 * 60_000)) return { error: "Too many attempts. Try again in a few minutes." };
  const p = loginSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: "Enter a valid email and a password of at least 8 characters." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(p.data);
  if (error) return { error: "Incorrect email or password, or email not yet verified." };
  const s = await getSession();
  if (!s?.profile?.is_active) { await supabase.auth.signOut(); return { error: "This account is deactivated. Contact the academy." }; }
  const next = String(fd.get("next") ?? "");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : s.primaryRole ? ROLE_HOME[s.primaryRole] : "/login?error=norole");
}

const regSchema = z.object({ full_name: z.string().trim().min(2).max(100), email: z.string().email(), password: z.string().min(8).max(72), phone: z.string().trim().max(20).optional() });
export async function register(_: FormState, fd: FormData): Promise<FormState> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "unknown";
  if (!await rateLimit(`reg:${ip}`, 5, 60 * 60_000)) return { error: "Too many sign-ups from this network. Try later." };
  const p = regSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Please check the form." };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: p.data.email, password: p.data.password,
    options: { data: { full_name: p.data.full_name }, emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback` },
  });
  if (error) return { error: error.message };
  if (data.user && data.user.identities?.length) {
    // Role is assigned HERE on the server — never from client-supplied metadata.
    const db = createAdminClient();
    await db.from("profiles").update({ phone: p.data.phone || null }).eq("id", data.user.id);
    await db.from("user_roles").upsert({ user_id: data.user.id, role: "student" }, { onConflict: "user_id,role" });
    await db.from("students").upsert({ profile_id: data.user.id }, { onConflict: "profile_id" });
  }
  return { notice: "Check your email to verify your account, then log in." };   // same message whether or not the email existed
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function requestPasswordReset(_: FormState, fd: FormData): Promise<FormState> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "unknown";
  if (!await rateLimit(`reset:${ip}`, 5, 60 * 60_000)) return { error: "Too many requests. Try again later." };
  const p = z.object({ email: z.string().email() }).safeParse(Object.fromEntries(fd)); if (!p.success) return { error: "Enter a valid email address." };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(p.data.email, { redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/reset-password` });
  return { notice: "If an account exists for that email, a reset link has been sent." };   // identical reply either way: no account enumeration
}
export async function updatePassword(_: FormState, fd: FormData): Promise<FormState> {
  const p = z.object({ password: z.string().min(8, "Use at least 8 characters").max(72), confirm: z.string() }).safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0]?.message };
  if (p.data.password !== p.data.confirm) return { error: "Passwords do not match." };
  const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) return { error: "Your reset link has expired. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password: p.data.password }); if (error) return { error: error.message };
  return { notice: "Password updated. You can keep using the app." };
}
