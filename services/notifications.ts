import { createClient } from "@/lib/supabase/server";
export async function unreadCount(): Promise<number> {
  const supabase = await createClient();   // RLS: own rows only
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("channel", "in_app").is("read_at", null);
  return count ?? 0;
}
