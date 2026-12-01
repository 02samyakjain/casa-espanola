"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
export async function markAllRead() {
  const supabase = await createClient();   // RLS lets a user update only their own notifications
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("channel", "in_app").is("read_at", null);
  revalidatePath("/notifications");
}
