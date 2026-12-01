import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { requireRole } from "@/lib/permissions";
export default async function Parents() {
  await requireRole("admin");
  const { data } = await createAdminClient().from("parents").select("id,profiles:profile_id(full_name,email,phone,is_active),parent_students(count)").order("created_at", { ascending: false }).limit(300);
  return (<div><div className="mb-4 flex items-center justify-between"><h1 className="text-3xl font-bold">Parents</h1><Button asChild variant="accent"><Link href="/admin/parents/new">Add parent</Link></Button></div>
    {!data?.length ? <EmptyState title="No parent accounts yet" /> : <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Name</th><th>Email</th><th>Phone</th><th>Children</th><th>Account</th><th /></tr></thead>
      <tbody>{data.map((p: any) => <tr key={p.id} className="border-b"><td className="p-3">{p.profiles?.full_name}</td><td>{p.profiles?.email}</td><td>{p.profiles?.phone}</td><td>{p.parent_students?.[0]?.count ?? 0}</td><td>{p.profiles?.is_active ? "Active" : "Deactivated"}</td><td><Link className="text-brand underline" href={`/admin/parents/${p.id}`}>Open</Link></td></tr>)}</tbody></table></div>}</div>);
}
