import Link from "next/link";
import { signOut } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
export type NavItem = { label: string; href: string };
export function DashboardShell({ title, nav, user, unread = 0, children }: { title: string; nav: NavItem[]; user: string; unread?: number; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-ivory md:flex">
      <aside className="bg-navy p-4 text-white md:min-h-screen md:w-60">
        <div className="mb-6 font-display text-lg font-bold">Casa Española<div className="text-xs font-sans font-normal text-white/60">{title}</div></div>
        <nav className="flex gap-2 overflow-x-auto md:flex-col">
          {nav.map((n) => <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-md px-3 py-2 text-sm text-white/85 hover:bg-white/10">{n.label}</Link>)}
        </nav>
      </aside>
      <div className="flex-1">
        <div className="flex items-center justify-between border-b border-navy/10 bg-white px-6 py-3">
          <span className="text-sm text-navy/70">Signed in as <b className="text-navy">{user}</b></span>
          <div className="flex items-center gap-3 text-sm"><Link href="/notifications" className="relative text-navy hover:underline" aria-label={`Notifications, ${unread} unread`}>Notifications{unread > 0 && <span className="ml-1 rounded-full bg-rojo px-1.5 py-0.5 text-xs text-white">{unread > 99 ? "99+" : unread}</span>}</Link><Link href="/announcements" className="text-navy/70 hover:underline">Announcements</Link><Link href="/settings/notifications" className="text-navy/70 hover:underline">Notification settings</Link><Link href="/reset-password" className="text-navy/70 hover:underline">Change password</Link><form action={signOut}><Button variant="outline" size="sm">Sign out</Button></form></div>
        </div>
        <main className="p-6">{children}</main>
      </div>
    </div>
  );
}
