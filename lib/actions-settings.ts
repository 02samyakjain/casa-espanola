"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/permissions";
import { setSetting } from "@/lib/settings";
import { audit } from "@/lib/audit";
/** The database enforces this too (payments_guard), so it cannot be bypassed by calling the API directly. */
export async function setSelfVerify(fd: FormData) {
  const s = await requireRole("admin"); const on = fd.get("allow") === "true";
  await setSetting("allow_self_verify", on ? "true" : "false", s.user.id); await audit(s.user.id, on ? "enable_self_verify" : "disable_self_verify", "setting", "allow_self_verify"); revalidatePath("/admin/settings");
}
