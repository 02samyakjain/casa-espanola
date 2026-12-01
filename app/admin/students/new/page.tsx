import { ActionForm } from "@/components/forms/action-form";
import { Field } from "@/components/forms/fields";
import { addStudent } from "../../actions";
import { requireRole } from "@/lib/permissions";
export default async function NewStudent() {
  await requireRole("admin");
  return (<div><h1 className="mb-4 text-3xl font-bold">Add student</h1>
    <ActionForm action={addStudent} submit="Create student" className="max-w-2xl space-y-4 rounded-xl bg-white p-6"><div className="grid gap-4 md:grid-cols-2">
      <Field label="Full name" name="full_name" required /><Field label="Email" name="email" type="email" required /><Field label="Phone" name="phone" type="tel" /><Field label="WhatsApp number" name="whatsapp_number" type="tel" />
      <Field label="Date of birth" name="date_of_birth" type="date" /><Field label="Parent / guardian name" name="guardian_name" />
      <Field label="Temporary password" name="password" type="password" minLength={10} required autoComplete="new-password" /></div>
      <p className="text-xs text-navy/60">Share the temporary password securely; the student should change it after first login.</p></ActionForm></div>);
}
