import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { AppRole } from "@/types";

export const ROLE_HOME: Record<AppRole, string> = { admin: "/admin", teacher: "/teacher", student: "/student", parent: "/parent" };
// Highest privilege wins when a user holds several roles.
const PRIORITY: AppRole[] = ["admin", "teacher", "parent", "student"];

/** Memoised per request, so layout + page + actions can all re-check authorisation for the price of one lookup. */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();   // validates JWT with Supabase, not just the cookie
  if (!user) return null;
  const [{ data: roles }, { data: profile }] = await Promise.all([
    supabase.from("user_roles").select("role").eq("user_id", user.id),
    supabase.from("profiles").select("full_name,is_active").eq("id", user.id).single(),
  ]);
  const held = (roles ?? []).map((r) => r.role as AppRole);
  return { user, profile, roles: held, primaryRole: PRIORITY.find((r) => held.includes(r)) ?? null };
});

/** Server-side guard for every protected layout/route handler. Redirects, never trusts the client. */
export async function requireRole(...allowed: AppRole[]) {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!s.profile?.is_active) redirect("/login?error=inactive");
  if (!s.roles.some((r) => allowed.includes(r))) redirect(s.primaryRole ? ROLE_HOME[s.primaryRole] : "/login?error=norole");
  return s;
}
