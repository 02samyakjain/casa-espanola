import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
const db = () => createAdminClient();

export const newUser = z.object({
  full_name: z.string().trim().min(2).max(100), email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().max(20).optional(), password: z.string().min(10, "Temporary password needs 10+ characters").max(72),
});
export async function createAccount(v: z.infer<typeof newUser>, role: "student" | "teacher" | "parent") {
  const admin = db();
  const { data, error } = await admin.auth.admin.createUser({ email: v.email, password: v.password, email_confirm: true, user_metadata: { full_name: v.full_name } });
  if (error || !data.user) return { error: error?.message.includes("already") ? "An account with this email already exists." : "Could not create the account." };
  const uid = data.user.id;
  try {
    await admin.from("profiles").update({ phone: v.phone || null }).eq("id", uid);
    const r1 = await admin.from("user_roles").insert({ user_id: uid, role }); if (r1.error) throw r1.error;
    return { uid };
  } catch { await admin.auth.admin.deleteUser(uid); return { error: "Could not finish creating the account." }; }
}
