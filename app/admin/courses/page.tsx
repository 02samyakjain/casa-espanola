import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { inr } from "@/lib/utils";
import { requireRole } from "@/lib/permissions";
export default async function Courses() {
  await requireRole("admin");
  const { data } = await createAdminClient().from("courses").select("*").order("level");
  return (<div><div className="mb-4 flex items-center justify-between"><h1 className="text-3xl font-bold">Courses</h1><Button asChild variant="accent"><Link href="/admin/courses/new">New course</Link></Button></div>
    {!data?.length ? <EmptyState title="No courses yet" hint="Create A1–B2 courses to start." /> :
      <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Level</th><th>Name</th><th>Weeks</th><th>Fee</th><th>Status</th><th /></tr></thead>
        <tbody>{data.map((c: any) => <tr key={c.id} className="border-b"><td className="p-3 font-semibold text-rojo">{c.level}</td><td>{c.name}{c.is_sample && <span className="ml-2 rounded bg-ivory px-1 text-xs">sample</span>}</td><td>{c.duration_weeks}</td><td>{inr(Number(c.fee_amount))}</td><td>{c.is_published ? "Published" : "Draft"}</td><td><Link className="text-brand underline" href={`/admin/courses/${c.id}`}>Edit</Link></td></tr>)}</tbody></table></div>}</div>);
}
