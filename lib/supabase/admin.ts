import "server-only";
import { createClient } from "@supabase/supabase-js";
import { requireEnv } from "@/lib/env";
/** Service-role client. BYPASSES RLS. Server-only; use for webhooks, grading, role assignment, public lead intake. */
export const createAdminClient = () =>
  createClient(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
