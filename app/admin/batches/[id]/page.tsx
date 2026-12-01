import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { BatchForm } from "@/components/courses/batch-form";
import { ActionForm } from "@/components/forms/action-form";
import { Select } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { enrollStudent, removeEnrollment } from "../../actions";
import { requireRole } from "@/lib/permissions";
export default async function ManageBatch({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin");
  const { id } = await params;
  const db = createAdminClient();
  const { data: batch } = await db.from("batches").select("*").eq("id", id).maybeSingle(); if (!batch) notFound();
  const [{ data: courses }, { data: teachers }, { data: enrolled }, { data: all }] = await Promise.all([
    db.from("courses").select("id,name,level").order("level"), db.from("teachers").select("id,profiles:profile_id(full_name)"),
    db.from("batch_students").select("student_id,students:student_id(student_code,profiles:profile_id(full_name))").eq("batch_id", id),
    db.from("students").select("id,student_code,profiles:profile_id(full_name)").eq("status", "active").order("student_code"),
  ]);
  const inBatch = new Set((enrolled ?? []).map((e: any) => e.student_id));
  const candidates = (all ?? []).filter((s: any) => !inBatch.has(s.id));
  return (<div className="space-y-8"><div><h1 className="mb-4 text-3xl font-bold">{batch.name}</h1><BatchForm batch={batch} courses={courses ?? []} teachers={teachers ?? []} /></div>
    <section className="max-w-2xl"><h2 className="mb-3 text-2xl">Students ({enrolled?.length ?? 0}/{batch.capacity})</h2>
      <ul className="divide-y rounded-xl bg-white">{(enrolled ?? []).map((e: any) => <li key={e.student_id} className="flex items-center justify-between p-3 text-sm"><span>{e.students?.profiles?.full_name} <span className="font-mono text-navy/50">{e.students?.student_code}</span></span>
        <form action={removeEnrollment}><input type="hidden" name="batch_id" value={id} /><input type="hidden" name="student_id" value={e.student_id} /><Button variant="ghost" size="sm" type="submit">Remove</Button></form></li>)}
        {!enrolled?.length && <li className="p-4 text-sm text-navy/60">No students enrolled yet.</li>}</ul>
      <ActionForm action={enrollStudent} submit="Enrol" className="mt-4 flex items-end gap-3 rounded-xl bg-white p-4"><input type="hidden" name="batch_id" value={id} />
        <Select label="Add student" name="student_id" options={candidates.map((s: any) => ({ value: s.id, label: `${s.profiles?.full_name} (${s.student_code})` }))} empty="Select…" required /></ActionForm></section></div>);
}
