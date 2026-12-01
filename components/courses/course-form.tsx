import { ActionForm } from "@/components/forms/action-form";
import { Field, TextArea, Select, Check } from "@/components/forms/fields";
import { saveCourse } from "@/app/admin/actions";
export function CourseForm({ course }: { course?: any }) {
  return (
    <ActionForm action={saveCourse} submit={course ? "Save course" : "Create course"} className="max-w-2xl space-y-4 rounded-xl bg-white p-6">
      {course && <input type="hidden" name="id" value={course.id} />}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Course name" name="name" required defaultValue={course?.name} />
        <Field label="URL slug" name="slug" required defaultValue={course?.slug} placeholder="a1" />
        <Select label="Level" name="level" defaultValue={course?.level ?? "A1"} options={["A1", "A2", "B1", "B2"].map((v) => ({ value: v, label: v }))} />
        <Field label="Duration (weeks)" name="duration_weeks" type="number" min={1} required defaultValue={course?.duration_weeks ?? 12} />
        <Field label="Fee (₹)" name="fee_amount" type="number" min={0} step="0.01" required defaultValue={course?.fee_amount ?? 0} />
      </div>
      <TextArea label="Description" name="description" defaultValue={course?.description ?? ""} />
      <TextArea label="Syllabus" name="syllabus" rows={6} defaultValue={course?.syllabus ?? ""} />
      <Check label="Published on the public website" name="is_published" defaultChecked={course?.is_published ?? true} />
    </ActionForm>
  );
}
