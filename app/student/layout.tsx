import { requireRole } from "@/lib/permissions";
import { unreadCount } from "@/services/notifications";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
export const dynamic = "force-dynamic";
export default async function Layout({ children }: { children: React.ReactNode }) {
  const s = await requireRole("student");
  const unread = await unreadCount();
  return <DashboardShell unread={unread} title="Student" user={s.profile?.full_name ?? s.user.email ?? ""} nav={[{label:"My learning",href:"/student"},{label:"Materials",href:"/student/materials"},{label:"Homework",href:"/student/homework"},{label:"Exams",href:"/student/exams"},{label:"Speaking",href:"/student/speaking"},{label:"Attendance",href:"/student/attendance"},{label:"Fees",href:"/student/fees"},{label:"Certificates",href:"/student/certificates"}]}>{children}</DashboardShell>;
}
