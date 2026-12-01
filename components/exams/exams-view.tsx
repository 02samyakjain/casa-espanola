import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { manageableBatches, scopedBatchIds, type Sess } from "@/lib/server/guards";
import { ActionForm } from "@/components/forms/action-form";
import { Field, Select, Check } from "@/components/forms/fields";
import { EmptyState } from "@/components/shared/empty-state";
import { createQuiz } from "@/lib/actions-exams";
import { fmt } from "@/lib/time";
export async function ExamsView({ s, base }: { s: Sess; base: string }) {
  const db = createAdminClient(); const scope = await scopedBatchIds(s); const batches = await manageableBatches(s);
  let q = db.from("quizzes").select("id,title,duration_minutes,total_marks,is_published,opens_at,closes_at,results_release_at,batches:batch_id(name),quiz_attempts(id,submitted_at)").order("created_at", { ascending: false }).limit(100);
  if (scope) q = q.in("batch_id", scope.length ? scope : ["00000000-0000-0000-0000-000000000000"]);
  const { data } = await q;
  return (<div className="space-y-8"><h1 className="text-3xl font-bold">Exams &amp; quizzes</h1>
    <ActionForm action={createQuiz} submit="Create exam" className="max-w-2xl space-y-4 rounded-xl bg-white p-6"><div className="grid gap-4 md:grid-cols-2">
      <Select label="Batch" name="batch_id" options={batches.map((b) => ({ value: b.id, label: `${b.courses?.level} · ${b.name}` }))} /><Field label="Title" name="title" required />
      <Field label="Time limit (minutes)" name="duration_minutes" type="number" min={1} max={300} defaultValue={30} required /><Select label="Release results" name="release_mode" defaultValue="manual" options={[{ value: "manual", label: "When I release them" }, { value: "immediate", label: "Immediately after submission" }, { value: "scheduled", label: "At a set time" }]} />
      <Field label="Opens (IST, optional)" name="opens_at" type="datetime-local" /><Field label="Closes (IST, optional)" name="closes_at" type="datetime-local" />
      <Field label="Release time (if scheduled)" name="release_at" type="datetime-local" /></div><Check label="Randomise question order for each student" name="randomize" defaultChecked />
      <p className="text-xs text-navy/60">You add questions next. Students cannot see questions, answers or scores until the exam is published and results are released.</p></ActionForm>
    {!data?.length ? <EmptyState title="No exams yet" /> : <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Exam</th><th>Batch</th><th>Time</th><th>Marks</th><th>Submitted</th><th>Status</th><th /></tr></thead>
      <tbody>{data.map((z: any) => <tr key={z.id} className="border-b"><td className="p-3">{z.title}</td><td>{z.batches?.name}</td><td>{z.duration_minutes} min</td><td>{Number(z.total_marks)}</td><td>{(z.quiz_attempts ?? []).filter((a: any) => a.submitted_at).length}</td><td>{z.is_published ? "Published" : "Draft"}{z.results_release_at && new Date(z.results_release_at) <= new Date() ? " · results out" : ""}</td><td><Link className="text-brand underline" href={`${base}/exams/${z.id}`}>Manage</Link></td></tr>)}</tbody></table></div>}</div>);
}
