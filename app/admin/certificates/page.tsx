import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { markCompleted, createCertificate, approveCertificate, revokeCertificate } from "@/lib/actions-certs";
import { requireRole } from "@/lib/permissions";
export default async function Certificates({ searchParams }: { searchParams: Promise<{ batch?: string }> }) {
  await requireRole("admin");
  const sp = await searchParams; const db = createAdminClient(); const batchId = /^[0-9a-f-]{36}$/.test(sp.batch ?? "") ? sp.batch! : null;
  const { data: batches } = await db.from("batches").select("id,name,status,courses:course_id(level)").order("start_date", { ascending: false }).limit(100);
  let roster: any[] = [], certs = new Map<string, any>(), att = new Map<string, any>();
  if (batchId) {
    const [{ data: r }, { data: c }, { data: a }] = await Promise.all([db.from("batch_students").select("student_id,completed_at,students:student_id(student_code,profiles:profile_id(full_name))").eq("batch_id", batchId), db.from("certificates").select("id,student_id,certificate_no,approved_at,revoked_at,revoke_reason").eq("batch_id", batchId), db.from("student_attendance_summary").select("student_id,percentage").eq("batch_id", batchId)]);
    roster = r ?? []; certs = new Map((c ?? []).map((x) => [x.student_id, x])); att = new Map((a ?? []).map((x) => [x.student_id, x]));
  }
  return (<div className="space-y-5"><h1 className="text-3xl font-bold">Certificates</h1>
    <div className="flex flex-wrap gap-2 text-sm">{(batches ?? []).map((b: any) => <Link key={b.id} href={`/admin/certificates?batch=${b.id}`} className={`rounded-full px-3 py-1 ${batchId === b.id ? "bg-navy text-white" : "bg-white"}`}>{b.courses?.level} · {b.name}</Link>)}</div>
    {!batchId ? <EmptyState title="Choose a batch" hint="Mark students as having completed the course, create their certificate, then approve it to issue." /> : (<>
      <form action={markCompleted}><input type="hidden" name="batch_id" value={batchId} /><Button variant="outline" size="sm">Mark every student in this batch as completed</Button></form>
      <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Student</th><th>Attendance</th><th>Completed</th><th>Certificate</th><th /></tr></thead>
        <tbody>{roster.map((r: any) => { const c = certs.get(r.student_id); const a = att.get(r.student_id); const status = !c ? "—" : c.revoked_at ? "Revoked" : c.approved_at ? "Issued" : "Awaiting approval";
          return (<tr key={r.student_id} className="border-b align-top"><td className="p-3">{r.students?.profiles?.full_name} <span className="font-mono text-xs text-navy/50">{r.students?.student_code}</span></td><td className={a && Number(a.percentage) < 75 ? "text-rojo" : ""}>{a ? `${a.percentage}%` : "—"}</td><td>{r.completed_at ? r.completed_at.slice(0, 10) : "No"}</td><td>{status}{c?.revoke_reason && <div className="text-xs text-navy/50">{c.revoke_reason}</div>}{c?.approved_at && !c.revoked_at && <div className="font-mono text-xs text-navy/50">{c.certificate_no}</div>}</td>
            <td className="space-y-2">{!r.completed_at && <form action={markCompleted}><input type="hidden" name="batch_id" value={batchId} /><input type="hidden" name="student_id" value={r.student_id} /><Button size="sm" variant="outline">Mark completed</Button></form>}
              {r.completed_at && !c && <form action={createCertificate}><input type="hidden" name="batch_id" value={batchId} /><input type="hidden" name="student_id" value={r.student_id} /><Button size="sm">Prepare certificate</Button></form>}
              {c && !c.approved_at && <form action={approveCertificate}><input type="hidden" name="id" value={c.id} /><Button size="sm" variant="accent">Approve &amp; issue</Button></form>}
              {c?.approved_at && !c.revoked_at && <><a className="text-brand underline" target="_blank" href={`/api/certificates/${c.id}/pdf`}>Download PDF</a><form action={revokeCertificate} className="flex gap-1"><input type="hidden" name="id" value={c.id} /><input name="reason" required minLength={3} placeholder="Reason to revoke" className="h-8 w-36 rounded border border-navy/20 px-2 text-xs" /><Button size="sm" variant="ghost">Revoke</Button></form></>}</td></tr>); })}
          {!roster.length && <tr><td className="p-4 text-navy/60" colSpan={5}>No students in this batch.</td></tr>}</tbody></table></div></>)}</div>);
}
