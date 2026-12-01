import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { requireRole } from "@/lib/permissions";
export default async function Teachers() {
  await requireRole("admin");
  const { data } = await createAdminClient().from("teachers").select("id,qualifications,profiles:profile_id(full_name,email,is_active),batches(count)").order("created_at");
  return (<div><div className="mb-4 flex items-center justify-between"><h1 className="text-3xl font-bold">Teachers</h1><Button asChild variant="accent"><Link href="/admin/teachers/new">Add teacher</Link></Button></div>
    {!data?.length ? <EmptyState title="No teachers yet" /> : <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Name</th><th>Email</th><th>Qualifications</th><th>Batches</th><th>Account</th><th /></tr></thead>
      <tbody>{data.map((t: any) => <tr key={t.id} className="border-b"><td className="p-3">{t.profiles?.full_name}</td><td>{t.profiles?.email}</td><td>{t.qualifications}</td><td>{t.batches?.[0]?.count ?? 0}</td><td>{t.profiles?.is_active ? "Active" : "Deactivated"}</td><td><Link className="text-brand underline" href={`/admin/teachers/${t.id}`}>Open</Link></td></tr>)}</tbody></table></div>}</div>);
}
