import { createAdminClient } from "@/lib/supabase/admin";
import { ActionForm } from "@/components/forms/action-form";
import { Field, TextArea, Check } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { createAnnouncement, deleteAnnouncement } from "@/lib/actions-announce";
import { fmt } from "@/lib/time";
import { requireRole } from "@/lib/permissions";
export default async function AdminAnnouncements() {
  await requireRole("admin");
  const db = createAdminClient();
  const [{ data: batches }, { data: list }] = await Promise.all([db.from("batches").select("id,name,courses:course_id(level)").in("status", ["planned", "active"]).order("name"), db.from("announcements").select("id,title,body,published_at,announcement_targets(role,batches:batch_id(name))").order("published_at", { ascending: false }).limit(50)]);
  return (<div className="space-y-8"><h1 className="text-3xl font-bold">Announcements</h1>
    <ActionForm action={createAnnouncement} submit="Publish & notify" className="max-w-2xl space-y-4 rounded-xl bg-white p-6"><Field label="Title" name="title" required /><TextArea label="Message" name="body" rows={4} required />
      <fieldset><legend className="mb-1 text-sm font-medium text-navy">Who should see it?</legend><div className="grid gap-1 md:grid-cols-3"><Check label="All students" name="aud_student" /><Check label="All parents" name="aud_parent" /><Check label="All teachers" name="aud_teacher" /></div></fieldset>
      <fieldset><legend className="mb-1 text-sm font-medium text-navy">Or specific batches (students, their parents and the teacher)</legend><div className="grid gap-1 md:grid-cols-2">{(batches ?? []).map((b: any) => <Check key={b.id} label={`${b.courses?.level} · ${b.name}`} name="batch_ids" value={b.id} />)}</div></fieldset>
      <p className="text-xs text-navy/60">Everyone gets an in-app notification; WhatsApp and email go only to people who opted in.</p></ActionForm>
    {!list?.length ? <EmptyState title="No announcements yet" /> : <ul className="space-y-3">{list.map((a: any) => <li key={a.id} className="rounded-xl bg-white p-4 text-sm"><div className="flex justify-between gap-2"><b className="text-navy">{a.title}</b><span className="text-xs text-navy/50">{fmt(a.published_at)}</span></div><p className="mt-1 whitespace-pre-line text-navy/80">{a.body}</p>
      <p className="mt-2 text-xs text-navy/50">To: {(a.announcement_targets ?? []).map((t: any) => t.role ? `all ${t.role}s` : t.batches?.name).join(", ")}</p><form action={deleteAnnouncement} className="mt-2"><input type="hidden" name="id" value={a.id} /><Button size="sm" variant="ghost">Delete</Button></form></li>)}</ul>}</div>);
}
