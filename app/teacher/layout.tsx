import { requireRole } from "@/lib/permissions";
import { unreadCount } from "@/services/notifications";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
export const dynamic = "force-dynamic";
export default async function Layout({ children }: { children: React.ReactNode }) {
  const s = await requireRole("teacher");
  const unread = await unreadCount();
  return <DashboardShell unread={unread} title="Teacher" user={s.profile?.full_name ?? s.user.email ?? ""} nav={[{label:"My batches",href:"/teacher"},{label:"Classes",href:"/teacher/classes"},{label:"Homework",href:"/teacher/homework"},{label:"Exams",href:"/teacher/exams"},{label:"Speaking",href:"/teacher/speaking"},{label:"Materials",href:"/teacher/materials"}]}>{children}</DashboardShell>;
}
