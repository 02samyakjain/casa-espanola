import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { ActionForm } from "@/components/forms/action-form";
import { Field, TextArea, Select, Check } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { updateLead, setLeadStage, setFollowUp, addLeadNote, convertLead, assignLead } from "@/lib/actions-crm";
import { SOURCES, STAGES, stageLabel, stageTone } from "@/lib/crm";
import { fmt, ACADEMY_TZ } from "@/lib/time";
import { requireRole } from "@/lib/permissions";
export default async function LeadDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin");
  const { id } = await params; const db = createAdminClient();
  const { data: l } = await db.from("leads").select("*").eq("id", id).maybeSingle(); if (!l) notFound();
  const [{ data: acts }, { data: demos }, { data: staff }, { data: batches }] = await Promise.all([
    db.from("lead_activities").select("id,kind,detail,created_at,actor:actor_id(full_name)").eq("lead_id", id).order("created_at", { ascending: false }).limit(100),
    db.from("demo_bookings").select("id,preferred_at,status,course,mode").eq("lead_id", id).order("preferred_at", { ascending: false }),
    db.from("user_roles").select("user_id,profiles:user_id(full_name)").eq("role", "admin"),
    db.from("batches").select("id,name,courses:course_id(level)").in("status", ["planned", "active"]).order("name")]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: ACADEMY_TZ }); const closed = l.stage === "converted"; const overdue = l.follow_up_on && l.follow_up_on <= today && !["converted", "lost"].includes(l.stage);
  return (<div className="space-y-6"><div className="flex flex-wrap items-center justify-between gap-2"><div><h1 className="text-3xl font-bold">{l.name}</h1><p className="text-sm text-navy/70">{l.phone}{l.email && ` · ${l.email}`} · {l.source} · <span className={`rounded px-2 py-0.5 text-xs ${stageTone[l.stage]}`}>{stageLabel(l.stage)}</span>{l.whatsapp_consent_at && <span className="ml-2 text-xs text-green-700">WhatsApp consent {l.whatsapp_consent_at.slice(0, 10)}</span>}</p></div>
      {l.converted_student_id && <Button asChild variant="outline"><Link href={`/admin/students/${l.converted_student_id}`}>Open student</Link></Button>}</div>
    {overdue && <p className="rounded-lg bg-rojo/10 p-3 text-sm text-rojo">Follow-up was due {l.follow_up_on}.</p>}
    <div className="grid gap-6 lg:grid-cols-2"><div className="space-y-6">
      {!closed && <>
        <ActionForm action={setLeadStage} submit="Move" className="space-y-3 rounded-xl bg-white p-5"><h2 className="font-display text-lg text-navy">Pipeline stage</h2><input type="hidden" name="id" value={id} /><div className="grid gap-3 md:grid-cols-2"><Select label="New stage" name="stage" defaultValue={l.stage} options={STAGES.filter((s) => s !== "converted").map((s) => ({ value: s, label: stageLabel(s) }))} /><Field label="Note (required if lost)" name="note" /></div></ActionForm>
        <div className="flex flex-wrap items-end gap-3 rounded-xl bg-white p-5"><form action={assignLead} className="flex items-end gap-2"><input type="hidden" name="id" value={id} /><Select label="Assigned to" name="assigned_to" defaultValue={l.assigned_to ?? ""} empty="Unassigned" options={(staff ?? []).map((s: any) => ({ value: s.user_id, label: s.profiles?.full_name ?? "Staff" }))} /><Button size="sm" variant="outline">Assign</Button></form></div>
        <ActionForm action={setFollowUp} submit="Set" className="space-y-3 rounded-xl bg-white p-5"><h2 className="font-display text-lg text-navy">Follow-up reminder</h2><input type="hidden" name="id" value={id} /><div className="grid gap-3 md:grid-cols-2"><Field label="Date (blank clears)" name="follow_up_on" type="date" defaultValue={l.follow_up_on ?? ""} /><Field label="What to do" name="note" /></div></ActionForm>
        <ActionForm action={addLeadNote} submit="Log" className="space-y-3 rounded-xl bg-white p-5"><h2 className="font-display text-lg text-navy">Log contact or note</h2><input type="hidden" name="id" value={id} /><Select label="Type" name="kind" options={[{ value: "call", label: "Phone call" }, { value: "whatsapp", label: "WhatsApp chat" }, { value: "email", label: "Email" }, { value: "visit", label: "Visit" }, { value: "note", label: "Note" }]} /><TextArea label="Details" name="detail" rows={2} required /></ActionForm></>}
      <ActionForm action={updateLead} submit="Save details" className="space-y-3 rounded-xl bg-white p-5"><h2 className="font-display text-lg text-navy">Details</h2><input type="hidden" name="id" value={id} /><div className="grid gap-3 md:grid-cols-2">
        <Field label="Name" name="name" defaultValue={l.name} required /><Field label="Phone" name="phone" defaultValue={l.phone} required /><Field label="Email" name="email" defaultValue={l.email ?? ""} />
        <Select label="Source" name="source" defaultValue={l.source} options={SOURCES.map((s) => ({ value: s, label: stageLabel(s) }))} /><Select label="Interested in" name="interested_course" defaultValue={l.interested_course ?? ""} empty="Not sure" options={["A1", "A2", "B1", "B2"].map((v) => ({ value: v, label: v }))} />
        <Select label="Mode" name="preferred_mode" defaultValue={l.preferred_mode ?? ""} empty="Either" options={[{ value: "online", label: "Online" }, { value: "offline", label: "Offline" }, { value: "hybrid", label: "Hybrid" }]} /></div>
        <TextArea label="Notes" name="notes" rows={3} defaultValue={l.notes ?? ""} /><Check label="Agreed to WhatsApp contact" name="whatsapp_consent" defaultChecked={!!l.whatsapp_consent_at} /></ActionForm>
      {!closed && l.stage !== "lost" && <ActionForm action={convertLead} submit="Convert to student" variant="accent" className="space-y-3 rounded-xl border-2 border-green-600 bg-white p-5"><h2 className="font-display text-lg text-navy">Convert to student</h2><input type="hidden" name="id" value={id} /><div className="grid gap-3 md:grid-cols-2">
        <Field label="Student login email" name="email" type="email" defaultValue={l.email ?? ""} required /><Field label="Temporary password" name="password" type="password" minLength={10} required autoComplete="new-password" /><Select label="Enrol in batch (optional)" name="batch_id" empty="Decide later" options={(batches ?? []).map((b: any) => ({ value: b.id, label: `${b.courses?.level} · ${b.name}` }))} /></div>
        <p className="text-xs text-navy/60">Creates the account and student ID, keeps the lead history, and closes this lead. WhatsApp consent is not carried over; the student opts in from their settings.</p></ActionForm>}</div>
    <div className="space-y-6"><section><h2 className="mb-2 text-xl">Demo bookings</h2><ul className="divide-y rounded-xl bg-white text-sm">{(demos ?? []).map((d: any) => <li key={d.id} className="flex justify-between p-3"><span>{fmt(d.preferred_at)} · {d.course ?? "any level"} · {d.mode ?? "any mode"}</span><span className="text-navy/70">{d.status.replace("_", " ")}</span></li>)}{!demos?.length && <li className="p-3 text-navy/60">None.</li>}</ul></section>
      <section><h2 className="mb-2 text-xl">Activity</h2><ol className="space-y-2">{(acts ?? []).map((a: any) => <li key={a.id} className="rounded-xl bg-white p-3 text-sm"><div className="flex justify-between gap-2"><b className="text-navy">{a.kind.replace(/_/g, " ")}</b><span className="text-xs text-navy/50">{fmt(a.created_at)}{a.actor?.full_name && ` · ${a.actor.full_name}`}</span></div>{a.detail && <p className="mt-1 whitespace-pre-line text-navy/80">{a.detail}</p>}</li>)}{!acts?.length && <li className="text-sm text-navy/60">No activity yet.</li>}</ol></section></div></div></div>);
}
