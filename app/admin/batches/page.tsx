import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { requireRole } from "@/lib/permissions";
export default async function Batches() {
  await requireRole("admin");
  const { data } = await createAdminClient().from("batches").select("id,name,mode,status,capacity,start_date,courses:course_id(level),teachers:teacher_id(profiles:profile_id(full_name)),batch_students(count)").order("start_date", { ascending: false });
  return (<div><div className="mb-4 flex items-center justify-between"><h1 className="text-3xl font-bold">Batches</h1><Button asChild variant="accent"><Link href="/admin/batches/new">New batch</Link></Button></div>
    {!data?.length ? <EmptyState title="No batches yet" /> :
      <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Batch</th><th>Level</th><th>Teacher</th><th>Mode</th><th>Seats</th><th>Starts</th><th>Status</th><th /></tr></thead>
        <tbody>{data.map((b: any) => <tr key={b.id} className="border-b"><td className="p-3">{b.name}</td><td>{b.courses?.level}</td><td>{b.teachers?.profiles?.full_name ?? "—"}</td><td>{b.mode}</td><td>{b.batch_students?.[0]?.count ?? 0}/{b.capacity}</td><td>{b.start_date}</td><td>{b.status}</td><td><Link className="text-brand underline" href={`/admin/batches/${b.id}`}>Manage</Link></td></tr>)}</tbody></table></div>}</div>);
}
