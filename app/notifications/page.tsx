import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, ROLE_HOME } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { describe } from "@/lib/notification-text";
import { markAllRead } from "@/lib/actions-notifications";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { fmt } from "@/lib/time";
export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";
export default async function Notifications() {
  const s = await getSession(); if (!s) redirect("/login?next=/notifications");
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("id,template,payload,created_at,read_at").eq("channel", "in_app").order("created_at", { ascending: false }).limit(50);
  return (<main className="mx-auto max-w-2xl px-4 py-10"><div className="mb-4 flex items-center justify-between"><h1 className="text-3xl font-bold">Notifications</h1>
      <div className="flex gap-2"><form action={markAllRead}><Button variant="outline" size="sm">Mark all read</Button></form><Button asChild variant="ghost" size="sm"><Link href={s.primaryRole ? ROLE_HOME[s.primaryRole] : "/"}>Back</Link></Button></div></div>
    {!data?.length ? <EmptyState title="You're all caught up" /> : <ul className="space-y-2">{data.map((n: any) => { const d = describe(n.template, n.payload ?? {}); return (
      <li key={n.id} className={`rounded-xl border p-4 ${n.read_at ? "bg-white" : "border-brand/40 bg-ivory"}`}><div className="flex justify-between gap-2"><b className="text-navy">{d.title}</b><span className="text-xs text-navy/50">{fmt(n.created_at)}</span></div><p className="text-sm text-navy/80">{d.body}</p>{d.href && <Link className="text-sm text-brand underline" href={d.href}>Open</Link>}</li>); })}</ul>}</main>);
}
