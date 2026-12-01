
import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";

const db = () => createAdminClient();

export const newUser = z.object({
  full_name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().max(20).optional(),
  password: z
    .string()
    .min(10, "Temporary password needs 10+ characters")
    .max(72),
});

export async function createAccount(
  v: z.infer<typeof newUser>,
  role: "student" | "teacher" | "parent"
) {
  const admin = db();

  // Step 1: Create authentication account
  const { data, error } = await admin.auth.admin.createUser({
    email: v.email,
    password: v.password,
    email_confirm: true,
    user_metadata: {
      full_name: v.full_name,
    },
  });

  if (error) {
    console.error("[ACCOUNT CREATE - AUTH]", error);

    if (
      error.message.toLowerCase().includes("already") ||
      error.code === "email_exists"
    ) {
      return {
        error: "An account with this email already exists.",
      };
    }

    return {
      error: `Auth error: ${error.message}`,
    };
  }

  if (!data.user) {
    return {
      error: "Supabase did not return a user.",
    };
  }

  const uid = data.user.id;

  try {
    // Step 2: Update profile
    const { error: profileError } = await admin
      .from("profiles")
      .update({
        phone: v.phone || null,
      })
      .eq("id", uid);

    if (profileError) {
      throw new Error(`Profile error: ${profileError.message}`);
    }

    // Step 3: Assign role
    const { error: roleError } = await admin
      .from("user_roles")
      .insert({
        user_id: uid,
        role,
      });

    if (roleError) {
      throw new Error(`Role error: ${roleError.message}`);
    }

    console.log("[ACCOUNT CREATE] Success:", uid);

    return { uid };

  } catch (err) {
    console.error("[ACCOUNT CREATE - DATABASE]", err);

    // Clean up Auth user if database operation fails
    const { error: deleteError } =
      await admin.auth.admin.deleteUser(uid);

    if (deleteError) {
      console.error("[ACCOUNT CREATE - CLEANUP]", deleteError);
    }

    return {
      error:
        err instanceof Error
          ? err.message
          : "Unknown database error",
    };
  }
}
