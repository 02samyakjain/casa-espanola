import { createAdminClient } from "@/lib/supabase/admin";
import { ActionForm } from "@/components/forms/action-form";
import { Field, Select } from "@/components/forms/fields";
import { createInvoice } from "@/lib/actions-fees";
import { inr } from "@/lib/utils";
import { requireRole } from "@/lib/permissions";
export default async function NewInvoice() {
  await requireRole("admin");
  const db = createAdminClient();
  const [{ data: students }, { data: batches }] = await Promise.all([db.from("students").select("id,student_code,profiles:profile_id(full_name)").eq("status", "active").order("student_code").limit(1000), db.from("batches").select("id,name,courses:course_id(level,fee_amount)").in("status", ["planned", "active"]).order("name")]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return (<div><h1 className="mb-4 text-3xl font-bold">New invoice</h1>
    <ActionForm action={createInvoice} submit="Create invoice" className="max-w-2xl space-y-4 rounded-xl bg-white p-6"><div className="grid gap-4 md:grid-cols-2">
      <Select label="Student" name="student_id" empty="Select…" required options={(students ?? []).map((s: any) => ({ value: s.id, label: `${s.profiles?.full_name} (${s.student_code})` }))} />
      <Select label="Batch (optional)" name="batch_id" empty="Not linked" options={(batches ?? []).map((b: any) => ({ value: b.id, label: `${b.name} · list fee ${inr(Number(b.courses?.fee_amount ?? 0))}` }))} />
      <Field label="Total fee (₹)" name="total" type="number" min={1} step="0.01" required /><Field label="Number of installments" name="installments" type="number" min={1} max={24} defaultValue={1} required />
      <Field label="First due date" name="first_due" type="date" defaultValue={today} required /><Field label="Days between installments" name="interval_days" type="number" min={7} max={120} defaultValue={30} required /></div>
      <p className="text-xs text-navy/60">The total is split into whole-paisa installments; the last absorbs rounding.</p></ActionForm></div>);
}
