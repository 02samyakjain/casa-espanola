import { requireRole } from "@/lib/permissions";
import { unreadCount } from "@/services/notifications";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
export const dynamic = "force-dynamic";
export default async function Layout({ children }: { children: React.ReactNode }) {
  const s = await requireRole("admin");
  const unread = await unreadCount();
  return <DashboardShell unread={unread} title="Admin" user={s.profile?.full_name ?? s.user.email ?? ""} nav={[{label:"Dashboard",href:"/admin"},{label:"Analytics",href:"/admin/analytics"},{label:"Students",href:"/admin/students"},{label:"Teachers",href:"/admin/teachers"},{label:"Parents",href:"/admin/parents"},{label:"Courses",href:"/admin/courses"},{label:"Batches",href:"/admin/batches"},{label:"Fees",href:"/admin/fees"},{label:"Materials",href:"/admin/materials"},{label:"Homework",href:"/admin/homework"},{label:"Classes",href:"/admin/classes"},{label:"Exams",href:"/admin/exams"},{label:"Speaking",href:"/admin/speaking"},{label:"Certificates",href:"/admin/certificates"},{label:"Attendance report",href:"/admin/reports"},{label:"Exam report",href:"/admin/reports/exams"},{label:"Leads (CRM)",href:"/admin/leads"},{label:"Demo bookings",href:"/admin/demos"},{label:"Announcements",href:"/admin/announcements"},{label:"Message outbox",href:"/admin/outbox"},{label:"Settings",href:"/admin/settings"}]}>{children}</DashboardShell>;
}
