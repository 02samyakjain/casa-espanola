import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { ActionForm } from "@/components/forms/action-form";
import { Field, Select } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { saveStudent, enrollStudent, setAccountActive } from "../../actions";
import { inr } from "@/lib/utils";
import { requireRole } from "@/lib/permissions";
export default async function StudentDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin");
  const { id } = await params;
  const db = createAdminClient();
  const { data: st } = await db.from("students").select("*,profiles:profile_id(id,full_name,email,phone,is_active)").eq("id", id).maybeSingle(); if (!st) notFound();
  const [{ data: bs }, { data: att }, { data: inv }, { data: pay }, { data: openBatches }, { data: subs }] = await Promise.all([
    db.from("batch_students").select("batch_id,batches:batch_id(name,status,courses:course_id(level))").eq("student_id", id),
    db.from("student_attendance_summary").select("batch_id,total_sessions,attended,percentage").eq("student_id", id),
    db.from("student_invoices").select("id,invoice_no,total_amount,amount_paid,status,due_date").eq("student_id", id).order("due_date"),
    db.from("payments").select("id,amount,method,state,created_at").eq("student_id", id).order("created_at", { ascending: false }).limit(10),
    db.from("batches").select("id,name").in("status", ["planned", "active"]).order("name"),
    db.from("submissions").select("marks,status,assignments:assignment_id(title,max_marks)").eq("student_id", id).order("submitted_at", { ascending: false }).limit(10),
  ]);
  const pct = new Map((att ?? []).map((a: any) => [a.batch_id, a]));
  const p = st.profiles;
  return (<div className="space-y-8"><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-bold">{p.full_name} <span className="font-mono text-lg text-navy/50">{st.student_code}</span></h1>
      <form action={setAccountActive}><input type="hidden" name="profile_id" value={p.id} /><input type="hidden" name="active" value={String(!p.is_active)} /><input type="hidden" name="back" value={`/admin/students/${id}`} /><Button variant={p.is_active ? "outline" : "accent"} type="submit">{p.is_active ? "Deactivate account" : "Reactivate account"}</Button></form></div>
    <ActionForm action={saveStudent} submit="Save profile" className="max-w-2xl space-y-4 rounded-xl bg-white p-6"><input type="hidden" name="id" value={id} /><div className="grid gap-4 md:grid-cols-2">
      <Field label="Full name" name="full_name" defaultValue={p.full_name} required /><Field label="Email (login)" name="email_ro" defaultValue={p.email} disabled /><Field label="Phone" name="phone" defaultValue={p.phone ?? ""} /><Field label="WhatsApp" name="whatsapp_number" defaultValue={st.whatsapp_number ?? ""} />
      <Field label="Date of birth" name="date_of_birth" type="date" defaultValue={st.date_of_birth ?? ""} /><Field label="Guardian" name="guardian_name" defaultValue={st.guardian_name ?? ""} /><Field label="Address" name="address" defaultValue={st.address ?? ""} />
      <Select label="Status" name="status" defaultValue={st.status} options={["active", "inactive", "alumni"].map((v) => ({ value: v, label: v }))} /></div></ActionForm>
    <section className="max-w-2xl"><h2 className="mb-2 text-2xl">Batches &amp; attendance</h2><ul className="divide-y rounded-xl bg-white text-sm">{(bs ?? []).map((b: any) => { const a: any = pct.get(b.batch_id); return <li key={b.batch_id} className="flex justify-between p-3"><span>{b.batches?.courses?.level} · {b.batches?.name}</span><span>{a ? `${a.percentage}% (${a.attended}/${a.total_sessions})` : "No sessions marked"}</span></li>; })}{!bs?.length && <li className="p-3 text-navy/60">Not enrolled in any batch.</li>}</ul>
      <ActionForm action={enrollStudent} submit="Enrol" className="mt-3 flex items-end gap-3 rounded-xl bg-white p-4"><input type="hidden" name="student_id" value={id} /><Select label="Add to batch" name="batch_id" empty="Select…" options={(openBatches ?? []).map((b: any) => ({ value: b.id, label: b.name }))} required /></ActionForm></section>
    <section className="max-w-2xl"><h2 className="mb-2 text-2xl">Homework</h2><ul className="divide-y rounded-xl bg-white text-sm">{(subs ?? []).map((s: any, i: number) => <li key={i} className="flex justify-between p-3"><span>{s.assignments?.title}</span><span>{s.status}{s.marks != null ? ` · ${s.marks}/${s.assignments?.max_marks}` : ""}</span></li>)}{!subs?.length && <li className="p-3 text-navy/60">No submissions yet.</li>}</ul></section>
    <section className="max-w-2xl"><h2 className="mb-2 text-2xl">Payment history</h2><ul className="divide-y rounded-xl bg-white text-sm">{(inv ?? []).map((i: any) => <li key={i.id} className="flex justify-between p-3"><span>{i.invoice_no} · due {i.due_date}</span><span>{inr(Number(i.amount_paid))}/{inr(Number(i.total_amount))} · {i.status}</span></li>)}{(pay ?? []).map((x: any) => <li key={x.id} className="flex justify-between p-3 text-navy/70"><span>{x.created_at.slice(0, 10)} · {x.method}</span><span>{inr(Number(x.amount))} · {x.state}</span></li>)}{!inv?.length && <li className="p-3 text-navy/60">No invoices yet (Stage 5).</li>}</ul></section></div>);
}
