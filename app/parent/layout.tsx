import { requireRole } from "@/lib/permissions";
import { unreadCount } from "@/services/notifications";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
export const dynamic = "force-dynamic";
export default async function Layout({ children }: { children: React.ReactNode }) {
  const s = await requireRole("parent");
  const unread = await unreadCount();
  return <DashboardShell unread={unread} title="Parent" user={s.profile?.full_name ?? s.user.email ?? ""} nav={[{label:"My children",href:"/parent"}]}>{children}</DashboardShell>;
}
