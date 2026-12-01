import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/forms/action-form";
import { DirectUpload } from "@/components/forms/direct-upload";
import { TextArea } from "@/components/forms/fields";
import { EmptyState } from "@/components/shared/empty-state";
import { submitHomework } from "@/lib/actions-teaching";
import { fmt } from "@/lib/time";
import { requireRole } from "@/lib/permissions";
const label: Record<string, string> = { pending: "Pending", submitted: "Submitted", late: "Submitted late", under_review: "Under review", graded: "Graded", returned: "Returned for correction" };
export default async function StudentHomework() {
  await requireRole("student");
  const supabase = await createClient();
  const [{ data: asg }, { data: subs }] = await Promise.all([
    supabase.from("assignments").select("id,title,instructions,due_at,max_marks,reference_path,batches:batch_id(name)").order("due_at", { ascending: false }),
    supabase.from("submissions").select("id,assignment_id,status,marks,submitted_at,submission_feedback(comments,created_at)"),
  ]);
  const by = new Map((subs ?? []).map((x: any) => [x.assignment_id, x]));
  return (<div className="space-y-4"><h1 className="text-3xl font-bold">Homework</h1>
    {!asg?.length ? <EmptyState title="No homework assigned" /> : asg.map((a: any) => { const sub: any = by.get(a.id); const status = sub?.status ?? "pending"; const overdue = !sub && new Date(a.due_at) < new Date();
      return (<div key={a.id} className="rounded-xl bg-white p-5"><div className="flex flex-wrap justify-between gap-2"><div><div className="font-display text-xl text-navy">{a.title}</div><div className="text-sm text-navy/60">{a.batches?.name} · due {fmt(a.due_at)} · {a.max_marks} marks</div></div>
          <span className={`h-fit rounded px-2 py-0.5 text-xs ${overdue ? "bg-rojo/10 text-rojo" : "bg-ivory"}`}>{overdue ? "Overdue" : label[status]}</span></div>
        {a.instructions && <p className="mt-2 whitespace-pre-line text-sm text-navy/80">{a.instructions}</p>}
        {a.reference_path && <a className="mt-2 inline-block text-sm text-brand underline" href={`/api/files/reference/${a.id}?dl=1`}>Download question sheet</a>}
        {sub?.marks != null && <p className="mt-2 font-medium">Marks: {sub.marks} / {a.max_marks}</p>}
        {(sub?.submission_feedback ?? []).map((f: any, i: number) => <p key={i} className="mt-1 rounded bg-ivory p-2 text-sm">Teacher: {f.comments}</p>)}
        {(!sub || sub.status === "returned") && <ActionForm action={submitHomework} submit={sub ? "Resubmit" : "Submit homework"} className="mt-4 space-y-3 border-t pt-4"><input type="hidden" name="assignment_id" value={a.id} />
          <DirectUpload bucket="submissions" label="Your file (PDF, DOCX, image or audio)" required={false} accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,.mp3,.wav,.m4a,.ogg,.webm" /><TextArea label="Or type your answer" name="text_answer" rows={3} /></ActionForm>}</div>); })}</div>);
}
