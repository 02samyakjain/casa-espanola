import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/shared/empty-state";
import { inr } from "@/lib/utils";
import { requireRole } from "@/lib/permissions";
export default async function StudentHome() {
  await requireRole("student");
  const supabase = await createClient();
  const [{ data: batches }, { data: invoices }, { data: sessions }] = await Promise.all([
    supabase.from("batches").select("id,name,mode,courses:course_id(level,name)"),
    supabase.from("student_invoices").select("id,invoice_no,total_amount,amount_paid,status,due_date"),
    supabase.from("class_sessions").select("id,starts_at,mode,meeting_url,location").gte("starts_at", new Date().toISOString()).order("starts_at").limit(5),
  ]);
  return (<div className="space-y-8"><h1 className="text-3xl font-bold">My learning</h1>
    <section><h2 className="mb-2 text-xl">My batches</h2>{!batches?.length ? <EmptyState title="You are not enrolled in a batch yet" hint="The academy will assign you after admission." /> :
      <div className="grid gap-3 md:grid-cols-2">{batches.map((b: any) => <div key={b.id} className="rounded-xl bg-white p-4"><b>{b.courses?.level} · {b.name}</b><div className="text-sm text-navy/60">{b.mode}</div></div>)}</div>}</section>
    <section><h2 className="mb-2 text-xl">Upcoming classes</h2>{!sessions?.length ? <EmptyState title="No upcoming classes scheduled" /> :
      <ul className="space-y-2">{sessions.map((s) => <li key={s.id} className="rounded-xl bg-white p-4 text-sm">{new Date(s.starts_at).toLocaleString("en-IN")} · {s.mode}{s.meeting_url ? <> · <a className="text-brand underline" href={s.meeting_url}>Join</a></> : s.location ? ` · ${s.location}` : ""}</li>)}</ul>}</section>
    <section><h2 className="mb-2 text-xl">Fees</h2>{!invoices?.length ? <EmptyState title="No invoices yet" /> :
      <ul className="space-y-2">{invoices.map((i) => <li key={i.id} className="flex justify-between rounded-xl bg-white p-4 text-sm"><span>{i.invoice_no} · due {i.due_date}</span><span>{inr(Number(i.amount_paid))} / {inr(Number(i.total_amount))} · {i.status}</span></li>)}</ul>}</section></div>);
}
