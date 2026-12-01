import { ActionForm } from "@/components/forms/action-form";
import { Field } from "@/components/forms/fields";
import { addParent } from "../../actions";
import { requireRole } from "@/lib/permissions";
export default async function NewParent() {
  await requireRole("admin");
  return (<div><h1 className="mb-4 text-3xl font-bold">Add parent</h1><ActionForm action={addParent} submit="Create parent" className="max-w-2xl space-y-4 rounded-xl bg-white p-6"><div className="grid gap-4 md:grid-cols-2">
    <Field label="Full name" name="full_name" required /><Field label="Email" name="email" type="email" required /><Field label="Phone" name="phone" type="tel" /><Field label="Temporary password" name="password" type="password" minLength={10} required autoComplete="new-password" /></div>
    <p className="text-xs text-navy/60">After creating the account, link the child on the next screen. Parents get read-only access.</p></ActionForm></div>);
}
