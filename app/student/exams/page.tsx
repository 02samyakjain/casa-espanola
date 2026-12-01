import Link from "next/link";
import { requireRole } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { EmptyState } from "@/components/shared/empty-state";
import { quizWindow } from "@/lib/quiz";
import { fmt } from "@/lib/time";
export default async function StudentExams() {
  const s = await requireRole("student"); const supabase = await createClient();
  const { data: quizzes } = await supabase.from("quizzes").select("id,title,duration_minutes,total_marks,opens_at,closes_at,results_release_at,batches:batch_id(name)").order("created_at", { ascending: false });   // RLS: published, my batches
  const { data: me } = await createAdminClient().from("students").select("id").eq("profile_id", s.user.id).maybeSingle();
  const { data: atts } = me ? await createAdminClient().from("quiz_attempts").select("quiz_id,submitted_at").eq("student_id", me.id) : { data: [] as any[] };
  const at = new Map((atts ?? []).map((a: any) => [a.quiz_id, a]));
  return (<div className="space-y-4"><h1 className="text-3xl font-bold">Exams &amp; quizzes</h1>
    {!quizzes?.length ? <EmptyState title="No exams available" hint="Your teacher will publish exams for your batch here." /> : quizzes.map((z: any) => { const a: any = at.get(z.id); const win = quizWindow(z.opens_at ? new Date(z.opens_at) : null, z.closes_at ? new Date(z.closes_at) : null); const released = z.results_release_at && new Date(z.results_release_at) <= new Date();
      const label = a?.submitted_at ? (released ? "Results available" : "Submitted · results pending") : a ? "In progress" : win === "not_open" ? `Opens ${fmt(z.opens_at)}` : win === "closed" ? "Closed" : "Available";
      return (<Link key={z.id} href={`/student/exams/${z.id}`} className="block rounded-xl bg-white p-5 hover:bg-ivory"><div className="flex flex-wrap justify-between gap-2"><div><div className="font-display text-xl text-navy">{z.title}</div><div className="text-sm text-navy/60">{z.batches?.name} · {z.duration_minutes} min · {Number(z.total_marks)} marks</div></div><span className="h-fit rounded bg-ivory px-2 py-0.5 text-xs">{label}</span></div></Link>); })}</div>);
}
