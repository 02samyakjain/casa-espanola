import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { manageableBatches, scopedBatchIds, type Sess } from "@/lib/server/guards";
import { ActionForm } from "@/components/forms/action-form";
import { DirectUpload } from "@/components/forms/direct-upload";
import { Field, TextArea, Select } from "@/components/forms/fields";
import { EmptyState } from "@/components/shared/empty-state";
import { createAssignment } from "@/lib/actions-teaching";
import { fmt } from "@/lib/time";

export async function HomeworkView({ s, base }: { s: Sess; base: string }) {
  const db = createAdminClient(); const scope = await scopedBatchIds(s); const batches = await manageableBatches(s);
  let q = db.from("assignments").select("id,title,due_at,max_marks,batches:batch_id(name),submissions(status)").order("due_at", { ascending: false }).limit(100);
  if (scope) q = q.in("batch_id", scope.length ? scope : ["00000000-0000-0000-0000-000000000000"]);
  const { data } = await q;
  return (<div className="space-y-8"><h1 className="text-3xl font-bold">Homework</h1>
    <ActionForm action={createAssignment} submit="Create homework" className="max-w-2xl space-y-4 rounded-xl bg-white p-6">
      <div className="grid gap-4 md:grid-cols-2"><Select label="Batch" name="batch_id" options={batches.map((b) => ({ value: b.id, label: `${b.courses?.level} · ${b.name}` }))} /><Field label="Title" name="title" required />
        <Field label="Deadline (IST)" name="due_at" type="datetime-local" required /><Field label="Maximum marks" name="max_marks" type="number" min={1} defaultValue={10} required /></div>
      <TextArea label="Instructions" name="instructions" /><DirectUpload bucket="reference" label="Question sheet / reference file (optional)" required={false} accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,.mp3,.wav,.m4a" /></ActionForm>
    {!data?.length ? <EmptyState title="No homework yet" /> :
      <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Title</th><th>Batch</th><th>Due</th><th>Submitted</th><th>To review</th><th /></tr></thead>
        <tbody>{data.map((a: any) => { const subs = a.submissions ?? []; return <tr key={a.id} className="border-b"><td className="p-3">{a.title}</td><td>{a.batches?.name}</td><td>{fmt(a.due_at)}</td><td>{subs.length}</td><td>{subs.filter((x: any) => ["submitted", "late", "under_review"].includes(x.status)).length}</td><td><Link className="text-brand underline" href={`${base}/homework/${a.id}`}>Review</Link></td></tr>; })}</tbody></table></div>}</div>);
}
