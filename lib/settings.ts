import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
export async function getSetting(key: string): Promise<string | null> {
  const { data } = await createAdminClient().from("app_settings").select("value").eq("key", key).maybeSingle(); return data?.value ?? null;
}
export async function setSetting(key: string, value: string, by: string) {
  await createAdminClient().from("app_settings").upsert({ key, value, updated_by: by, updated_at: new Date().toISOString() }, { onConflict: "key" });
}
