import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { manageableBatches, scopedBatchIds, type Sess } from "@/lib/server/guards";
import { ActionForm } from "@/components/forms/action-form";
import { Field, TextArea, Select } from "@/components/forms/fields";
import { EmptyState } from "@/components/shared/empty-state";
import { createSessions } from "@/lib/actions-teaching";
import { fmt } from "@/lib/time";

export async function ClassesView({ s, base }: { s: Sess; base: string }) {
  const db = createAdminClient(); const scope = await scopedBatchIds(s); const batches = await manageableBatches(s);
  let q = db.from("class_sessions").select("id,starts_at,ends_at,mode,meeting_url,location,batches:batch_id(name),attendance(status)").gte("starts_at", new Date(Date.now() - 14 * 864e5).toISOString()).order("starts_at").limit(150);
  if (scope) q = q.in("batch_id", scope.length ? scope : ["00000000-0000-0000-0000-000000000000"]);
  const { data } = await q;
  return (<div className="space-y-8"><h1 className="text-3xl font-bold">Classes &amp; attendance</h1>
    <ActionForm action={createSessions} submit="Schedule" className="max-w-2xl space-y-4 rounded-xl bg-white p-6"><div className="grid gap-4 md:grid-cols-2">
      <Select label="Batch" name="batch_id" options={batches.map((b) => ({ value: b.id, label: `${b.courses?.level} · ${b.name}` }))} />
      <Select label="Mode" name="mode" options={[{ value: "online", label: "Online" }, { value: "offline", label: "Offline" }, { value: "hybrid", label: "Hybrid" }]} />
      <Field label="Starts (IST)" name="starts_at" type="datetime-local" required /><Field label="Ends (IST)" name="ends_at" type="datetime-local" required />
      <Field label="Online meeting link (https)" name="meeting_url" type="url" /><Field label="Classroom location" name="location" />
      <Field label="Repeat weekly for (weeks)" name="weeks" type="number" min={1} max={26} defaultValue={1} /></div><TextArea label="Notes (optional)" name="notes" rows={1} /></ActionForm>
    {!data?.length ? <EmptyState title="No classes scheduled" /> :
      <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">When</th><th>Batch</th><th>Mode</th><th>Where</th><th>Marked</th><th /></tr></thead>
        <tbody>{data.map((c: any) => <tr key={c.id} className="border-b"><td className="p-3">{fmt(c.starts_at)}</td><td>{c.batches?.name}</td><td>{c.mode}</td><td>{c.meeting_url ? <a className="text-brand underline" href={c.meeting_url} target="_blank" rel="noopener noreferrer">Meeting link</a> : c.location}</td><td>{c.attendance?.length ?? 0}</td><td><Link className="text-brand underline" href={`${base}/classes/${c.id}`}>Attendance</Link></td></tr>)}</tbody></table></div>}</div>);
}
