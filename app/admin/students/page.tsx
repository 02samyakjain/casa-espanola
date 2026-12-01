import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination, pageParam, range } from "@/components/shared/pagination";
import { requireRole } from "@/lib/permissions";
export default async function Students({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  await requireRole("admin");
  const sp = await searchParams; const page = pageParam(sp.page); const [from, to] = range(page);
  const q = (sp.q ?? "").replace(/[%,()*\\]/g, "").trim().slice(0, 60);
  let query = createAdminClient().from("students").select("id,student_code,status,profiles:profile_id!inner(full_name,email,phone,is_active,is_sample)", { count: "exact" }).order("created_at", { ascending: false }).range(from, to);
  if (q) query = query.ilike("profiles.full_name", `%${q}%`);
  const { data, count } = await query;
  return (<div><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h1 className="text-3xl font-bold">Students</h1>
    <div className="flex gap-2"><Button asChild variant="outline"><a href="/admin/students/export">Export CSV</a></Button><Button asChild variant="accent"><Link href="/admin/students/new">Add student</Link></Button></div></div>
    <form className="mb-4"><input name="q" defaultValue={q} placeholder="Search by name…" className="h-10 w-full max-w-sm rounded-md border border-navy/20 px-3 text-sm" /></form>
    {!data?.length ? <EmptyState title={q ? "No matching students" : "No students yet"} /> :
      <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">ID</th><th>Name</th><th>Email</th><th>Phone</th><th>Status</th><th /></tr></thead>
        <tbody>{data.map((s: any) => <tr key={s.id} className="border-b"><td className="p-3 font-mono">{s.student_code}</td><td>{s.profiles?.full_name}{s.profiles?.is_sample && <span className="ml-2 rounded bg-ivory px-1 text-xs">sample</span>}</td><td>{s.profiles?.email}</td><td>{s.profiles?.phone}</td><td>{s.profiles?.is_active ? s.status : "deactivated"}</td><td><Link className="text-brand underline" href={`/admin/students/${s.id}`}>Open</Link></td></tr>)}</tbody></table></div>}<Pagination page={page} total={count ?? 0} base="/admin/students" params={{ q }} /></div>);
}
