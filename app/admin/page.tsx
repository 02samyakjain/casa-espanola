import { getAdminStats } from "@/services/admin-stats";
import { StatCard } from "@/components/dashboard/stat-card";
import { inr } from "@/lib/utils";
import { requireRole } from "@/lib/permissions";
export default async function AdminHome() {
  await requireRole("admin");
  const s = await getAdminStats();
  return (<div><h1 className="mb-6 text-3xl font-bold">Dashboard</h1>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <StatCard label="Total students" value={s.students} /><StatCard label="Active students" value={s.activeStudents} />
      <StatCard label="Teachers" value={s.teachers} /><StatCard label="Active batches" value={s.activeBatches} />
      <StatCard label="Revenue this month" value={inr(s.monthlyRevenue)} hint="Verified payments only" /><StatCard label="Outstanding fees" value={inr(s.outstanding)} />
      <StatCard label="Upcoming classes" value={s.upcomingClasses} /><StatCard label="Pending homework reviews" value={s.pendingReviews} /><StatCard label="New leads" value={s.newLeads} /><StatCard label="Lead follow-ups due" value={s.followUpsDue} hint="Today or overdue" />
    </div></div>);
}
