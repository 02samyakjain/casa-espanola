import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/shared/empty-state";
import { inr } from "@/lib/utils";
import { fmt } from "@/lib/time";
import { requireRole } from "@/lib/permissions";
// Strictly read-only: this page performs SELECTs only, and RLS exposes no write policy to parents.
export default async function ParentHome() {
  await requireRole("parent");
  const supabase = await createClient();
  const { data: kids } = await supabase.from("students").select("id,student_code,profiles:profile_id(full_name)");
  const [{ data: att }, { data: subs }, { data: inv }, { data: next }, { data: rcp }, { data: exams }, { data: certs }] = await Promise.all([
    supabase.from("student_attendance_summary").select("student_id,percentage,attended,total_sessions"),
    supabase.from("submissions").select("student_id,status,marks,assignments:assignment_id(title,max_marks)").order("submitted_at", { ascending: false }).limit(40),
    supabase.from("student_invoices").select("student_id,invoice_no,total_amount,amount_paid,status,due_date"),
    supabase.from("class_sessions").select("id,starts_at,batches:batch_id(name)").gte("starts_at", new Date().toISOString()).order("starts_at").limit(5),
    supabase.from("payment_receipts").select("id,receipt_no,payments:payment_id(student_id,amount,paid_on)").order("issued_at", { ascending: false }).limit(40),
    supabase.from("quiz_attempts").select("student_id,score,quizzes:quiz_id(title,total_marks)").order("submitted_at", { ascending: false }).limit(60),   // RLS releases a result to a parent only after the release time
    supabase.from("certificates").select("id,student_id,level,certificate_no,revoked_at"),
  ]);
  return (<div className="space-y-6"><h1 className="text-3xl font-bold">My children</h1>
    {!kids?.length ? <EmptyState title="No children linked yet" hint="The academy links your account to your child's record." /> :
      kids.map((k: any) => { const a = (att ?? []).filter((x: any) => x.student_id === k.id); const hw = (subs ?? []).filter((x: any) => x.student_id === k.id).slice(0, 5); const fees = (inv ?? []).filter((x: any) => x.student_id === k.id);
        return (<section key={k.id} className="rounded-xl bg-white p-5"><div className="font-display text-2xl text-navy">{k.profiles?.full_name} <span className="font-mono text-sm text-navy/50">{k.student_code}</span></div>
          <div className="mt-3 grid gap-4 md:grid-cols-4">
            <div><h3 className="text-sm font-semibold text-navy">Attendance</h3>{a.length ? a.map((x: any, i: number) => <p key={i} className="text-sm">{x.percentage}% ({x.attended}/{x.total_sessions})</p>) : <p className="text-sm text-navy/60">Nothing recorded yet</p>}</div>
            <div><h3 className="text-sm font-semibold text-navy">Recent homework</h3>{hw.length ? hw.map((x: any, i: number) => <p key={i} className="text-sm">{x.assignments?.title}: {x.status}{x.marks != null ? ` (${x.marks}/${x.assignments?.max_marks})` : ""}</p>) : <p className="text-sm text-navy/60">No submissions yet</p>}</div>
            <div><h3 className="text-sm font-semibold text-navy">Test results</h3>{(exams ?? []).filter((x: any) => x.student_id === k.id).slice(0, 5).map((x: any, i: number) => <p key={i} className="text-sm">{x.quizzes?.title}: {Number(x.score ?? 0)}/{Number(x.quizzes?.total_marks)}</p>)}{!(exams ?? []).some((x: any) => x.student_id === k.id) && <p className="text-sm text-navy/60">No released results</p>}{(certs ?? []).filter((x: any) => x.student_id === k.id && !x.revoked_at).map((x: any) => <p key={x.id} className="text-sm"><a className="text-brand underline" href={`/api/certificates/${x.id}/pdf`}>Certificate {x.level}</a></p>)}</div>
            <div><h3 className="text-sm font-semibold text-navy">Fees</h3>{fees.length ? fees.map((x: any, i: number) => <p key={i} className="text-sm">{x.invoice_no}: {inr(Number(x.amount_paid))}/{inr(Number(x.total_amount))} · {x.status}</p>) : <p className="text-sm text-navy/60">No invoices</p>}{(rcp ?? []).filter((x: any) => x.payments?.student_id === k.id).slice(0, 5).map((x: any) => <p key={x.id} className="text-sm"><a className="text-brand underline" target="_blank" href={`/api/receipts/${x.id}/pdf`}>Receipt {x.receipt_no}</a> · {inr(Number(x.payments?.amount))}</p>)}</div></div></section>); })}
    {!!next?.length && <section><h2 className="mb-2 text-xl">Upcoming classes</h2><ul className="space-y-1 text-sm">{next.map((c: any) => <li key={c.id} className="rounded-lg bg-white p-3">{c.batches?.name} · {fmt(c.starts_at)}</li>)}</ul></section>}</div>);
}
