import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSession, ROLE_HOME } from "@/lib/permissions";
/** Landing point for email-verification and password-reset links (PKCE code exchange). */
export async function GET(req: Request) {
  const url = new URL(req.url); const base = process.env.NEXT_PUBLIC_SITE_URL ?? url.origin; const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") ?? "";
  if (!code) return NextResponse.redirect(`${base}/login?error=link`);
  const { error } = await (await createClient()).auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(`${base}/login?error=link`);
  const safe = next.startsWith("/") && !next.startsWith("//") ? next : null;
  const s = await getSession();
  return NextResponse.redirect(`${base}${safe ?? (s?.primaryRole ? ROLE_HOME[s.primaryRole] : "/login")}`);
}
