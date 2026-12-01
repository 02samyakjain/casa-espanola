import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { notify, adminUserIds } from "@/lib/notify";

const db = () => createAdminClient();
/** Safe to run hourly or daily: every message carries a dedupe key, so nobody is told the same thing twice. */
export async function runReminderJobs(today: string) {
  const now = new Date(); const out = { homework: 0, classes: 0, followUps: 0 };

  // Homework due within 36h: only students who have not submitted yet (and their parents)
  const { data: due } = await db().from("assignments").select("id,title,due_at,batch_id").gt("due_at", now.toISOString()).lte("due_at", new Date(now.getTime() + 36 * 36e5).toISOString());
  for (const a of due ?? []) {
    const [{ data: roster }, { data: subs }] = await Promise.all([db().from("batch_students").select("student_id,students:student_id(profile_id)").eq("batch_id", a.batch_id), db().from("submissions").select("student_id").eq("assignment_id", a.id).in("status", ["submitted", "late", "under_review", "graded"])]);
    const done = new Set((subs ?? []).map((x) => x.student_id)); const ids = (roster ?? []).filter((r: any) => !done.has(r.student_id)).map((r: any) => r.students?.profile_id).filter(Boolean);
    out.homework += await notify(ids, "homework_deadline", { title: a.title, due_at: a.due_at }, { dedupe: `hwdue:${a.id}` });
  }

  // Classes starting in the next 24h
  const { data: classes } = await db().from("class_sessions").select("id,batch_id,starts_at,meeting_url,location,batches:batch_id(name)").gt("starts_at", now.toISOString()).lte("starts_at", new Date(now.getTime() + 24 * 36e5).toISOString());
  for (const c of classes ?? []) {
    const { data: roster } = await db().from("batch_students").select("students:student_id(profile_id)").eq("batch_id", c.batch_id);
    out.classes += await notify((roster ?? []).map((r: any) => r.students?.profile_id).filter(Boolean), "class_reminder", { batch: (c as any).batches?.name, starts_at: c.starts_at, where: c.meeting_url ?? c.location ?? "" }, { dedupe: `class:${c.id}`, parents: false });
  }

  // Lead follow-ups: each assignee gets one message per day; unassigned ones go to all admins
  const { data: leads } = await db().from("leads").select("id,name,assigned_to").lte("follow_up_on", today).not("stage", "in", "(converted,lost)");
  const by = new Map<string, { id: string; name: string }[]>(); const unassigned: { id: string; name: string }[] = [];
  for (const l of leads ?? []) l.assigned_to ? by.set(l.assigned_to, [...(by.get(l.assigned_to) ?? []), l]) : unassigned.push(l);
  for (const [uid, ls] of by) out.followUps += await notify([uid], "lead_followup", { count: ls.length, name: ls.length === 1 ? ls[0].name : undefined, lead_id: ls.length === 1 ? ls[0].id : undefined }, { dedupe: `leadfu:${today}`, parents: false });
  if (unassigned.length) out.followUps += await notify(await adminUserIds(), "lead_followup", { count: unassigned.length }, { dedupe: `leadfu-un:${today}`, parents: false });
  return out;
}
