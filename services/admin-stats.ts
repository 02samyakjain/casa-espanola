import { createAdminClient } from "@/lib/supabase/admin";
/** Every number on the admin dashboard is computed from the database. Callers must already have passed requireRole('admin'). */
export async function getAdminStats() {
  const db = createAdminClient();
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const [students, activeStudents, teachers, batches, leads, upcoming, pendingReviews, rev, outstanding, followUps] = await Promise.all([
    count(db.from("students").select("id", { count: "exact", head: true })),
    count(db.from("students").select("id", { count: "exact", head: true }).eq("status", "active")),
    count(db.from("teachers").select("id", { count: "exact", head: true })),
    count(db.from("batches").select("id", { count: "exact", head: true }).eq("status", "active")),
    count(db.from("leads").select("id", { count: "exact", head: true }).eq("stage", "new")),
    count(db.from("class_sessions").select("id", { count: "exact", head: true }).gte("starts_at", new Date().toISOString())),
    count(db.from("submissions").select("id", { count: "exact", head: true }).in("status", ["submitted", "late", "under_review"])),
    db.from("payments").select("amount").eq("state", "verified").gte("verified_at", monthStart.toISOString()),
    db.from("student_invoices").select("total_amount,amount_paid").in("status", ["pending", "partially_paid", "overdue"]),
    count(db.from("leads").select("id", { count: "exact", head: true }).lte("follow_up_on", today).not("stage", "in", "(converted,lost)")),
  ]);
  const sum = (rows: { amount: number }[] | null) => (rows ?? []).reduce((a, r) => a + Number(r.amount), 0);
  return {
    students, activeStudents, followUpsDue: followUps, teachers, activeBatches: batches, newLeads: leads, upcomingClasses: upcoming, pendingReviews,
    monthlyRevenue: sum(rev.data),
    outstanding: (outstanding.data ?? []).reduce((a, r) => a + Number(r.total_amount) - Number(r.amount_paid), 0),
  };
}
