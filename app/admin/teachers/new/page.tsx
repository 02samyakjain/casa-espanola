import { ActionForm } from "@/components/forms/action-form";
import { Field, TextArea } from "@/components/forms/fields";
import { addTeacher } from "../../actions";
import { requireRole } from "@/lib/permissions";
export default async function NewTeacher() {
  await requireRole("admin");
  return (<div><h1 className="mb-4 text-3xl font-bold">Add teacher</h1>
    <ActionForm action={addTeacher} submit="Create teacher" className="max-w-2xl space-y-4 rounded-xl bg-white p-6"><div className="grid gap-4 md:grid-cols-2">
      <Field label="Full name" name="full_name" required /><Field label="Email" name="email" type="email" required /><Field label="Phone" name="phone" type="tel" /><Field label="Qualifications" name="qualifications" />
      <Field label="Temporary password" name="password" type="password" minLength={10} required autoComplete="new-password" /></div><TextArea label="Bio (shown on the public Teachers page)" name="bio" /></ActionForm></div>);
}
