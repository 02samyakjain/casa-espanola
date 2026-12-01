import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { CourseForm } from "@/components/courses/course-form";
import { ActionForm } from "@/components/forms/action-form";
import { Field } from "@/components/forms/fields";
import { addModule, addLesson } from "../../actions";
import { requireRole } from "@/lib/permissions";
export default async function EditCourse({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin");
  const { id } = await params;
  const db = createAdminClient();
  const { data: course } = await db.from("courses").select("*").eq("id", id).maybeSingle(); if (!course) notFound();
  const { data: modules } = await db.from("course_modules").select("id,title,position,lessons(id,title,position)").eq("course_id", id).order("position");
  return (<div className="space-y-8"><div><h1 className="mb-4 text-3xl font-bold">{course.level} – {course.name}</h1><CourseForm course={course} /></div>
    <section className="max-w-2xl"><h2 className="mb-3 text-2xl">Modules &amp; lessons</h2>
      <div className="space-y-4">{(modules ?? []).map((m: any) => (
        <div key={m.id} className="rounded-xl bg-white p-4"><div className="font-medium text-navy">{m.position}. {m.title}</div>
          <ul className="mt-2 list-disc pl-6 text-sm text-navy/80">{(m.lessons ?? []).sort((a: any, b: any) => a.position - b.position).map((l: any) => <li key={l.id}>{l.title}</li>)}</ul>
          <ActionForm action={addLesson} submit="Add lesson" className="mt-3 flex flex-wrap items-end gap-2"><input type="hidden" name="module_id" value={m.id} /><input type="hidden" name="course_id" value={id} /><Field label="Lesson title" name="title" required /></ActionForm></div>))}</div>
      <ActionForm action={addModule} submit="Add module" className="mt-4 flex flex-wrap items-end gap-2 rounded-xl bg-white p-4"><input type="hidden" name="course_id" value={id} /><Field label="New module title" name="title" required /></ActionForm></section></div>);
}
