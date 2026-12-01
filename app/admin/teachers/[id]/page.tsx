import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { ActionForm } from "@/components/forms/action-form";
import { Field, TextArea, Check } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { saveTeacher, setAccountActive } from "../../actions";
import { requireRole } from "@/lib/permissions";
export default async function TeacherDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin");
  const { id } = await params;
  const db = createAdminClient();
  const { data: t } = await db.from("teachers").select("*,profiles:profile_id(id,full_name,email,phone,is_active)").eq("id", id).maybeSingle(); if (!t) notFound();
  const { data: batches } = await db.from("batches").select("id,name,status,timetable,courses:course_id(level)").eq("teacher_id", id);
  const { data: acts } = await db.from("audit_logs").select("action,entity,created_at").eq("actor_id", t.profile_id).order("created_at", { ascending: false }).limit(10);
  const p = t.profiles;
  return (<div className="space-y-8"><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-bold">{p.full_name}</h1>
      <form action={setAccountActive}><input type="hidden" name="profile_id" value={p.id} /><input type="hidden" name="active" value={String(!p.is_active)} /><input type="hidden" name="back" value={`/admin/teachers/${id}`} /><Button variant={p.is_active ? "outline" : "accent"} type="submit">{p.is_active ? "Deactivate account" : "Reactivate account"}</Button></form></div>
    <ActionForm action={saveTeacher} submit="Save teacher" className="max-w-2xl space-y-4 rounded-xl bg-white p-6"><input type="hidden" name="id" value={id} /><div className="grid gap-4 md:grid-cols-2">
      <Field label="Full name" name="full_name" defaultValue={p.full_name} required /><Field label="Phone" name="phone" defaultValue={p.phone ?? ""} /><Field label="Qualifications" name="qualifications" defaultValue={t.qualifications ?? ""} /></div>
      <TextArea label="Bio" name="bio" defaultValue={t.bio ?? ""} />
      <div className="space-y-2"><Check label="Show on public Teachers page" name="public_profile" defaultChecked={t.public_profile} /><Check label="Can upload study materials" name="can_upload_materials" defaultChecked={t.can_upload_materials} /><Check label="Can grade homework" name="can_grade" defaultChecked={t.can_grade} /></div></ActionForm>
    <section className="max-w-2xl"><h2 className="mb-2 text-2xl">Schedule &amp; batches</h2><ul className="divide-y rounded-xl bg-white text-sm">{(batches ?? []).map((b: any) => <li key={b.id} className="p-3"><b>{b.courses?.level} · {b.name}</b> ({b.status})<div className="text-navy/60">{(b.timetable ?? []).map((x: any) => `${x.day} ${x.start}-${x.end}`).join(" · ") || "No timetable"}</div></li>)}{!batches?.length && <li className="p-3 text-navy/60">No batches assigned. Assign from a batch page.</li>}</ul></section>
    <section className="max-w-2xl"><h2 className="mb-2 text-2xl">Recent activity</h2><ul className="divide-y rounded-xl bg-white text-sm">{(acts ?? []).map((a: any, i: number) => <li key={i} className="flex justify-between p-3"><span>{a.action} {a.entity}</span><span className="text-navy/60">{new Date(a.created_at).toLocaleString("en-IN")}</span></li>)}{!acts?.length && <li className="p-3 text-navy/60">No recorded activity yet.</li>}</ul></section></div>);
}
