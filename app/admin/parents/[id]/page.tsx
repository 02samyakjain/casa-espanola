import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { ActionForm } from "@/components/forms/action-form";
import { Field, Select } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { linkChild, unlinkChild, setAccountActive } from "../../actions";
import { requireRole } from "@/lib/permissions";
export default async function ParentDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin");
  const { id } = await params; const db = createAdminClient();
  const { data: par } = await db.from("parents").select("id,profiles:profile_id(id,full_name,email,phone,is_active)").eq("id", id).maybeSingle(); if (!par) notFound();
  const [{ data: kids }, { data: all }] = await Promise.all([db.from("parent_students").select("student_id,relationship,students:student_id(student_code,profiles:profile_id(full_name))").eq("parent_id", id), db.from("students").select("id,student_code,profiles:profile_id(full_name)").order("student_code").limit(2000)]);
  const linked = new Set((kids ?? []).map((k: any) => k.student_id)); const p: any = par.profiles;
  return (<div className="space-y-6"><div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-3xl font-bold">{p.full_name}</h1>
      <form action={setAccountActive}><input type="hidden" name="profile_id" value={p.id} /><input type="hidden" name="active" value={String(!p.is_active)} /><input type="hidden" name="back" value={`/admin/parents/${id}`} /><Button variant={p.is_active ? "outline" : "accent"}>{p.is_active ? "Deactivate account" : "Reactivate account"}</Button></form></div>
    <p className="text-navy/70">{p.email} · {p.phone ?? "no phone"}</p>
    <section className="max-w-2xl"><h2 className="mb-2 text-xl">Linked children</h2><ul className="divide-y rounded-xl bg-white text-sm">{(kids ?? []).map((k: any) => <li key={k.student_id} className="flex items-center justify-between p-3"><span>{k.students?.profiles?.full_name} <span className="font-mono text-navy/50">{k.students?.student_code}</span> {k.relationship && `· ${k.relationship}`}</span>
      <form action={unlinkChild}><input type="hidden" name="parent_id" value={id} /><input type="hidden" name="student_id" value={k.student_id} /><Button size="sm" variant="ghost">Unlink</Button></form></li>)}{!kids?.length && <li className="p-3 text-navy/60">No children linked yet.</li>}</ul>
      <ActionForm action={linkChild} submit="Link child" className="mt-3 flex flex-wrap items-end gap-3 rounded-xl bg-white p-4"><input type="hidden" name="parent_id" value={id} />
        <Select label="Student" name="student_id" empty="Select…" required options={(all ?? []).filter((s: any) => !linked.has(s.id)).map((s: any) => ({ value: s.id, label: `${s.profiles?.full_name} (${s.student_code})` }))} /><Field label="Relationship" name="relationship" placeholder="Mother" /></ActionForm></section></div>);
}
