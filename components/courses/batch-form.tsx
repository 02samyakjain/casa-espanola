import { ActionForm } from "@/components/forms/action-form";
import { Field, TextArea, Select } from "@/components/forms/fields";
import { saveBatch } from "@/app/admin/actions";
export const ttText = (tt: any[] | null) => (tt ?? []).map((t) => `${t.day} ${t.start}-${t.end}`).join("\n");
export function BatchForm({ batch, courses, teachers }: { batch?: any; courses: any[]; teachers: any[] }) {
  return (
    <ActionForm action={saveBatch} submit={batch ? "Save batch" : "Create batch"} className="max-w-2xl space-y-4 rounded-xl bg-white p-6">
      {batch && <input type="hidden" name="id" value={batch.id} />}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Batch name" name="name" required defaultValue={batch?.name} placeholder="A1 Evening – Jan 2027" />
        <Select label="Course" name="course_id" defaultValue={batch?.course_id} options={courses.map((c) => ({ value: c.id, label: `${c.level} – ${c.name}` }))} />
        <Select label="Teacher" name="teacher_id" defaultValue={batch?.teacher_id ?? ""} empty="Unassigned" options={teachers.map((t) => ({ value: t.id, label: t.profiles?.full_name ?? t.id }))} />
        <Select label="Mode" name="mode" defaultValue={batch?.mode ?? "online"} options={[{ value: "online", label: "Online" }, { value: "offline", label: "Offline" }, { value: "hybrid", label: "Hybrid" }]} />
        <Field label="Capacity" name="capacity" type="number" min={1} required defaultValue={batch?.capacity ?? 20} />
        <Select label="Status" name="status" defaultValue={batch?.status ?? "planned"} options={["planned", "active", "completed", "cancelled"].map((v) => ({ value: v, label: v }))} />
        <Field label="Start date" name="start_date" type="date" required defaultValue={batch?.start_date} />
        <Field label="End date" name="end_date" type="date" defaultValue={batch?.end_date ?? ""} />
      </div>
      <TextArea label="Weekly timetable (one slot per line, e.g. Mon 18:00-19:00)" name="timetable" rows={3} defaultValue={ttText(batch?.timetable)} />
    </ActionForm>
  );
}
