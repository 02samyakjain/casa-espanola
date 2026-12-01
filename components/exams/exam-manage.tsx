import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManageBatch, type Sess } from "@/lib/server/guards";
import { AddQuestionForm } from "@/components/exams/add-question-form";
import { StatCard } from "@/components/dashboard/stat-card";
import { Button } from "@/components/ui/button";
import { deleteQuestion, setQuizPublished, releaseResults } from "@/lib/actions-exams";
import { QTYPES } from "@/lib/quiz";
import { fmt } from "@/lib/time";
export async function ExamManage({ s, id, base }: { s: Sess; id: string; base: string }) {
  const db = createAdminClient();
  const { data: z } = await db.from("quizzes").select("*,batches:batch_id(name)").eq("id", id).maybeSingle(); if (!z || !(await canManageBatch(s, z.batch_id))) notFound();
  const [{ data: qs }, { data: atts }, { count: enrolled }] = await Promise.all([
    db.from("questions").select("id,type,prompt,marks,position").eq("quiz_id", id).order("position"),
    db.from("quiz_attempts").select("id,score,submitted_at,needs_manual_review,students:student_id(student_code,profiles:profile_id(full_name))").eq("quiz_id", id),
    db.from("batch_students").select("student_id", { count: "exact", head: true }).eq("batch_id", z.batch_id),
  ]);
  const done = (atts ?? []).filter((a) => a.submitted_at); const total = Number(z.total_marks) || 1; const pcts = done.map((a) => (100 * Number(a.score ?? 0)) / total);
  const avg = pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null; const released = z.results_release_at && new Date(z.results_release_at) <= new Date(); const locked = (atts ?? []).length > 0;
  return (<div className="space-y-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-3xl font-bold">{z.title}</h1><p className="text-sm text-navy/70">{z.batches?.name} · {z.duration_minutes} min · {Number(z.total_marks)} marks{z.opens_at && ` · opens ${fmt(z.opens_at)}`}{z.closes_at && ` · closes ${fmt(z.closes_at)}`}</p></div>
      <div className="flex gap-2"><form action={setQuizPublished}><input type="hidden" name="id" value={id} /><Button variant={z.is_published ? "outline" : "accent"}>{z.is_published ? "Unpublish" : "Publish to students"}</Button></form>
        {!released && <form action={releaseResults}><input type="hidden" name="id" value={id} /><Button variant="outline">Release results now</Button></form>}</div></div>
    <div className="grid gap-4 sm:grid-cols-4"><StatCard label="Enrolled" value={enrolled ?? 0} /><StatCard label="Submitted" value={done.length} /><StatCard label="Average" value={avg == null ? "—" : `${avg}%`} /><StatCard label="Needs marking" value={done.filter((a) => a.needs_manual_review).length} /></div>
    <p className="text-sm text-navy/70">Results are {released ? <b>released</b> : <b>hidden from students</b>}{!released && z.results_release_at && ` until ${fmt(z.results_release_at)}`}.</p>
    <section><h2 className="mb-2 text-xl">Questions ({qs?.length ?? 0})</h2>{locked && <p className="mb-2 text-sm text-amber-700">Locked: students have started this exam.</p>}
      <ol className="divide-y rounded-xl bg-white text-sm">{(qs ?? []).map((q: any) => <li key={q.id} className="flex flex-wrap items-center justify-between gap-2 p-3"><span><span className="mr-2 rounded bg-ivory px-1.5 text-xs">{QTYPES.find((t) => t.value === q.type)?.label}</span>{q.prompt.slice(0, 110)}</span>
        <span className="flex items-center gap-3"><b>{Number(q.marks)}</b>{!locked && <form action={deleteQuestion}><input type="hidden" name="id" value={q.id} /><Button size="sm" variant="ghost">Delete</Button></form>}</span></li>)}{!qs?.length && <li className="p-4 text-navy/60">No questions yet.</li>}</ol></section>
    {!locked && <section><h2 className="mb-2 text-xl">Add a question</h2><AddQuestionForm quizId={id} /></section>}
    <section><h2 className="mb-2 text-xl">Results</h2>{!atts?.length ? <p className="text-sm text-navy/60">No attempts yet.</p> : <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Student</th><th>Status</th><th>Score</th><th /></tr></thead>
      <tbody>{atts.map((a: any) => <tr key={a.id} className="border-b"><td className="p-3">{a.students?.profiles?.full_name} <span className="font-mono text-xs text-navy/50">{a.students?.student_code}</span></td><td>{a.submitted_at ? (a.needs_manual_review ? "Needs marking" : "Marked") : "In progress"}</td><td>{a.submitted_at ? `${Number(a.score ?? 0)} / ${Number(z.total_marks)}` : "—"}</td><td>{a.submitted_at && <Link className="text-brand underline" href={`${base}/exams/${id}/grade/${a.id}`}>Review</Link>}</td></tr>)}</tbody></table></div>}</section></div>);
}
