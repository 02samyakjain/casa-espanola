import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/shared/empty-state";
import { requireRole } from "@/lib/permissions";
export default async function StudentCertificates() {
  await requireRole("student");
  const { data } = await (await createClient()).from("certificates").select("id,level,certificate_no,completion_date,revoked_at").order("completion_date", { ascending: false });   // RLS: approved only
  return (<div className="space-y-4"><h1 className="text-3xl font-bold">My certificates</h1>
    {!data?.length ? <EmptyState title="No certificates yet" hint="You receive a certificate after completing a course and approval by the academy." /> : data.map((c: any) => <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-5"><div><div className="font-display text-2xl text-navy">Spanish {c.level}</div><div className="font-mono text-xs text-navy/50">{c.certificate_no} · completed {c.completion_date}</div></div>{c.revoked_at ? <span className="text-sm text-rojo">Revoked</span> : <a className="rounded-md bg-navy px-4 py-2 text-sm text-white" href={`/api/certificates/${c.id}/pdf`}>Download PDF</a>}</div>)}</div>);
}
