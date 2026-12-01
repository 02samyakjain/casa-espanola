"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { dispatchPending } from "@/lib/notify-dispatch";
export async function retryNotification(fd: FormData) {
  const s = await requireRole("admin"); const id = z.string().uuid().parse(fd.get("id"));
  await createAdminClient().from("notifications").update({ status: "queued", attempts: 0, last_error: null, next_attempt_at: new Date().toISOString() }).eq("id", id).eq("status", "failed").in("channel", ["whatsapp", "email"]);   // consent is re-checked when it is sent
  await audit(s.user.id, "retry", "notification", id); revalidatePath("/admin/outbox");
}
export async function sendQueuedNow() { const s = await requireRole("admin"); const r = await dispatchPending(50); await audit(s.user.id, "dispatch_now", "notification", undefined, r); revalidatePath("/admin/outbox"); }
