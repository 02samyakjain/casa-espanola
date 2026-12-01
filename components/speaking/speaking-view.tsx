import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { manageableBatches, scopedBatchIds, type Sess } from "@/lib/server/guards";
import { ActionForm } from "@/components/forms/action-form";
import { Field, TextArea, Select } from "@/components/forms/fields";
import { EmptyState } from "@/components/shared/empty-state";
import { createSpeakingTask } from "@/lib/actions-speaking";
import { fmt } from "@/lib/time";
export async function SpeakingView({ s, base }: { s: Sess; base: string }) {
  const db = createAdminClient(); const scope = await scopedBatchIds(s); const batches = await manageableBatches(s);
  let q = db.from("speaking_tasks").select("id,title,due_at,batches:batch_id(name),speaking_submissions(id,status)").order("created_at", { ascending: false }).limit(100);
  if (scope) q = q.in("batch_id", scope.length ? scope : ["00000000-0000-0000-0000-000000000000"]);
  const { data } = await q;
  return (<div className="space-y-8"><h1 className="text-3xl font-bold">Speaking practice</h1>
    <ActionForm action={createSpeakingTask} submit="Create task" className="max-w-2xl space-y-4 rounded-xl bg-white p-6"><div className="grid gap-4 md:grid-cols-2"><Select label="Batch" name="batch_id" options={batches.map((b) => ({ value: b.id, label: `${b.courses?.level} · ${b.name}` }))} /><Field label="Title" name="title" required /><Field label="Due (IST, optional)" name="due_at" type="datetime-local" /></div>
      <TextArea label="Instructions (what should the student say?)" name="instructions" /></ActionForm>
    {!data?.length ? <EmptyState title="No speaking tasks yet" /> : <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Task</th><th>Batch</th><th>Due</th><th>Recordings</th><th>To review</th><th /></tr></thead>
      <tbody>{data.map((t: any) => { const subs = t.speaking_submissions ?? []; return <tr key={t.id} className="border-b"><td className="p-3">{t.title}</td><td>{t.batches?.name}</td><td>{t.due_at ? fmt(t.due_at) : "—"}</td><td>{subs.length}</td><td>{subs.filter((x: any) => x.status === "submitted").length}</td><td><Link className="text-brand underline" href={`${base}/speaking/${t.id}`}>Open</Link></td></tr>; })}</tbody></table></div>}</div>);
}
