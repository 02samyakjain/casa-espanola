"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { fail, done, type ActionState } from "@/lib/action-state";
import { notify } from "@/lib/notify";

const db = () => createAdminClient(); const uuid = z.string().uuid();
export async function createAnnouncement(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = z.object({ title: z.string().trim().min(3).max(150), body: z.string().trim().min(3).max(4000) }).safeParse(Object.fromEntries(fd)); if (!p.success) return fail(`${String(p.error.issues[0]?.path[0] ?? "Form")}: ${p.error.issues[0]?.message}`);
  const roles = (["student", "parent", "teacher"] as const).filter((r) => fd.get(`aud_${r}`) === "on");
  const batchIds = [...new Set(fd.getAll("batch_ids").map(String))].filter((b) => uuid.safeParse(b).success);
  if (!roles.length && !batchIds.length) return fail("Choose who should see this announcement.");
  const { data: a, error } = await db().from("announcements").insert({ title: p.data.title, body: p.data.body, created_by: s.user.id }).select("id").single(); if (error) return fail("Could not publish.");
  await db().from("announcement_targets").insert([...roles.map((role) => ({ announcement_id: a.id, role })), ...batchIds.map((batch_id) => ({ announcement_id: a.id, batch_id }))]);
  // recipients: whole roles + the students, parents and teacher of each targeted batch
  const ids = new Set<string>();
  for (const r of roles) { const { data } = await db().from("user_roles").select("user_id").eq("role", r); (data ?? []).forEach((x) => ids.add(x.user_id)); }
  for (const b of batchIds) {
    const [{ data: bs }, { data: bt }] = await Promise.all([db().from("batch_students").select("students:student_id(id,profile_id)").eq("batch_id", b), db().from("batches").select("teachers:teacher_id(profile_id)").eq("id", b).maybeSingle()]);
    const sids = (bs ?? []).map((x: any) => x.students?.id).filter(Boolean); (bs ?? []).forEach((x: any) => x.students?.profile_id && ids.add(x.students.profile_id));
    if (sids.length) { const { data: ps } = await db().from("parent_students").select("parents:parent_id(profile_id)").in("student_id", sids); (ps ?? []).forEach((x: any) => x.parents?.profile_id && ids.add(x.parents.profile_id)); }
    if ((bt as any)?.teachers?.profile_id) ids.add((bt as any).teachers.profile_id);
  }
  const n = await notify([...ids], "announcement", { title: p.data.title, body: p.data.body.slice(0, 300), id: a.id }, { dedupe: `ann:${a.id}`, parents: false });
  await audit(s.user.id, "create", "announcement", a.id, { recipients: ids.size }); revalidatePath("/admin/announcements"); revalidatePath("/announcements");
  return done(`Published. ${ids.size} people notified (${n} messages queued across their chosen channels).`);
}
export async function deleteAnnouncement(fd: FormData) {
  const s = await requireRole("admin"); const id = uuid.parse(fd.get("id")); await db().from("announcements").delete().eq("id", id);
  await audit(s.user.id, "delete", "announcement", id); revalidatePath("/admin/announcements"); revalidatePath("/announcements");
}
