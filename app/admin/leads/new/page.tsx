import { ActionForm } from "@/components/forms/action-form";
import { Field, TextArea, Select, Check } from "@/components/forms/fields";
import { createLead } from "@/lib/actions-crm";
import { SOURCES, stageLabel } from "@/lib/crm";
import { requireRole } from "@/lib/permissions";
export default async function NewLead() {
  await requireRole("admin");
  return (<div><h1 className="mb-4 text-3xl font-bold">Add lead</h1>
    <ActionForm action={createLead} submit="Create lead" className="max-w-2xl space-y-4 rounded-xl bg-white p-6"><div className="grid gap-4 md:grid-cols-2">
      <Field label="Name" name="name" required /><Field label="Phone / WhatsApp" name="phone" type="tel" required /><Field label="Email" name="email" type="email" />
      <Select label="Source" name="source" defaultValue="phone" options={SOURCES.filter((s) => s !== "website").map((s) => ({ value: s, label: stageLabel(s) }))} />
      <Select label="Interested in" name="interested_course" empty="Not sure" options={["A1", "A2", "B1", "B2"].map((v) => ({ value: v, label: v }))} /><Select label="Preferred mode" name="preferred_mode" empty="Either" options={[{ value: "online", label: "Online" }, { value: "offline", label: "Offline" }, { value: "hybrid", label: "Hybrid" }]} />
      <Field label="First follow-up" name="follow_up_on" type="date" /></div><TextArea label="Notes" name="notes" rows={3} />
      <Check label="They agreed to be contacted on WhatsApp" name="whatsapp_consent" /><p className="text-xs text-navy/60">Duplicates are blocked: an open lead with the same phone number (ignoring +91, spaces and dashes) cannot be created twice.</p></ActionForm></div>);
}
