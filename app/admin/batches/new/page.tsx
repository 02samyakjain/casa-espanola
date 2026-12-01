import { createAdminClient } from "@/lib/supabase/admin";
import { BatchForm } from "@/components/courses/batch-form";
import { requireRole } from "@/lib/permissions";
export default async function NewBatch() {
  await requireRole("admin");
  const db = createAdminClient();
  const [{ data: courses }, { data: teachers }] = await Promise.all([db.from("courses").select("id,name,level").order("level"), db.from("teachers").select("id,profiles:profile_id(full_name)")]);
  return <div><h1 className="mb-4 text-3xl font-bold">New batch</h1><BatchForm courses={courses ?? []} teachers={teachers ?? []} /></div>;
}
