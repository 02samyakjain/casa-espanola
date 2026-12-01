import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/permissions";

export type Sess = Awaited<ReturnType<typeof requireRole>>;
export const isAdmin = (s: Sess) => s.roles.includes("admin");

export async function teacherRow(userId: string) {
  const { data } = await createAdminClient().from("teachers").select("id,can_upload_materials,can_grade").eq("profile_id", userId).maybeSingle();
  return data as { id: string; can_upload_materials: boolean; can_grade: boolean } | null;
}
/** Admin: always true. Teacher: only for batches they are assigned to. Server-side, independent of RLS. */
export async function canManageBatch(s: Sess, batchId: string): Promise<boolean> {
  if (isAdmin(s)) return true;
  const t = await teacherRow(s.user.id);
  if (!t) return false;
  const { data } = await createAdminClient().from("batches").select("id").eq("id", batchId).eq("teacher_id", t.id).maybeSingle();
  return !!data;
}
export async function manageableBatches(s: Sess) {
  const db = createAdminClient();
  let q = db.from("batches").select("id,name,status,courses:course_id(level)").in("status", ["planned", "active"]).order("name");
  if (!isAdmin(s)) { const t = await teacherRow(s.user.id); if (!t) return []; q = q.eq("teacher_id", t.id); }
  const { data } = await q;
  return (data ?? []) as any[];
}

/** Batch ids the user may manage; null = all (admin). */
export async function scopedBatchIds(s: Sess): Promise<string[] | null> {
  if (isAdmin(s)) return null;
  const t = await teacherRow(s.user.id); if (!t) return [];
  const { data } = await createAdminClient().from("batches").select("id").eq("teacher_id", t.id);
  return (data ?? []).map((b) => b.id);
}
