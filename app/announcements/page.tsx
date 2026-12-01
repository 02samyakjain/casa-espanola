import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, ROLE_HOME } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/shared/empty-state";
import { fmt } from "@/lib/time";
export const metadata: Metadata = { title: "Announcements" };
export const dynamic = "force-dynamic";
export default async function Announcements() {
  const s = await getSession(); if (!s) redirect("/login?next=/announcements");
  const { data } = await (await createClient()).from("announcements").select("id,title,body,published_at").order("published_at", { ascending: false }).limit(50);   // RLS: only ones targeted at my role / my (or my child's) batch
  return (<main className="mx-auto max-w-2xl px-4 py-10"><div className="mb-4 flex items-center justify-between"><h1 className="text-3xl font-bold">Announcements</h1><Link className="text-sm text-brand underline" href={s.primaryRole ? ROLE_HOME[s.primaryRole] : "/"}>Back</Link></div>
    {!data?.length ? <EmptyState title="No announcements" /> : <ul className="space-y-3">{data.map((a: any) => <li key={a.id} className="rounded-xl bg-white p-5"><div className="flex justify-between gap-2"><h2 className="font-display text-xl text-navy">{a.title}</h2><span className="text-xs text-navy/50">{fmt(a.published_at)}</span></div><p className="mt-2 whitespace-pre-line text-sm text-navy/80">{a.body}</p></li>)}</ul>}</main>);
}
