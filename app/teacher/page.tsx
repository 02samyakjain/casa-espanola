import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/shared/empty-state";
import { requireRole } from "@/lib/permissions";
export default async function TeacherHome() {
  await requireRole("teacher");
  const supabase = await createClient();           // RLS: returns only this teacher's batches
  const { data } = await supabase.from("batches").select("id,name,mode,status,start_date,courses:course_id(level)").order("start_date");
  return (<div><h1 className="mb-4 text-3xl font-bold">My batches</h1>
    {!data?.length ? <EmptyState title="No batches assigned yet" hint="The admin assigns batches to you." /> :
      <div className="grid gap-4 md:grid-cols-2">{data.map((b: any) => <div key={b.id} className="rounded-xl bg-white p-5"><div className="font-display text-xl">{b.name}</div><div className="text-sm text-navy/60">{b.courses?.level} · {b.mode} · {b.status} · starts {b.start_date}</div></div>)}</div>}</div>);
}
