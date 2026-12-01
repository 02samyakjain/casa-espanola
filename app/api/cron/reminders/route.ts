import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { queueInApp } from "@/lib/notify";
import { nextInstallment, reminderDue } from "@/lib/fees";
import { ACADEMY_TZ } from "@/lib/time";
import { finalizeAllExpired } from "@/lib/exams-server";
import { runReminderJobs } from "@/lib/reminders";
import { dispatchPending } from "@/lib/notify-dispatch";

/** Daily job (vercel.json). Refreshes overdue statuses, then queues fee reminders: 3 days before, on the day, weekly while overdue. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = createAdminClient(); const today = new Date().toLocaleDateString("en-CA", { timeZone: ACADEMY_TZ });
  const { data: open } = await db.from("student_invoices").select("id,due_date,amount_paid,students:student_id(profile_id),invoice_items(amount,due_date)").in("status", ["pending", "partially_paid", "overdue"]);
  let queued = 0;
  for (const inv of open ?? []) {
    await db.rpc("recompute_invoice", { p_invoice: inv.id });                       // flips to 'overdue' when an installment has passed
    const nxt = nextInstallment((inv as any).invoice_items ?? [], Number(inv.amount_paid), inv.due_date); if (!nxt) continue;
    const kind = reminderDue(nxt.due_date, today); if (!kind) continue;
    const { error } = await db.from("fee_reminders").insert({ invoice_id: inv.id, remind_on: today });   // unique(invoice_id, remind_on) => once per day
    if (error) continue;
    const uid = (inv as any).students?.profile_id; if (uid) { await queueInApp([uid], "fee_reminder", { invoice_id: inv.id, kind, due_date: nxt.due_date, outstanding: nxt.outstanding }); queued++; }
    await db.from("fee_reminders").update({ sent_at: new Date().toISOString() }).eq("invoice_id", inv.id).eq("remind_on", today);
  }
  const examsClosed = await finalizeAllExpired();   // grade exams whose timer ran out while the student was away
  await db.from("rate_limits").delete().lt("window_start", new Date(Date.now() - 864e5).toISOString());   // housekeeping
  const jobs = await runReminderJobs(today);
  const sent = await dispatchPending(100);   // send what the jobs above just queued
  return NextResponse.json({ checked: open?.length ?? 0, queued, examsClosed, ...jobs, sent });
}
