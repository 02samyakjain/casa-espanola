import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination, pageParam, range } from "@/components/shared/pagination";
import { retryNotification, sendQueuedNow } from "@/lib/actions-outbox";
import { whatsappConfigured } from "@/lib/whatsapp/cloud";
import { emailConfigured } from "@/lib/email/resend";
import { fmt } from "@/lib/time";
import { requireRole } from "@/lib/permissions";
const ST = ["queued", "sent", "delivered", "read", "failed"]; const CH = ["whatsapp", "email"];
export default async function Outbox({ searchParams }: { searchParams: Promise<{ status?: string; channel?: string; page?: string }> }) {
  await requireRole("admin");
  const sp = await searchParams; const page = pageParam(sp.page); const [from, to] = range(page); const status = ST.includes(sp.status ?? "") ? sp.status! : ""; const channel = CH.includes(sp.channel ?? "") ? sp.channel! : ""; const db = createAdminClient();
  let q = db.from("notifications").select("id,channel,template,status,attempts,last_error,created_at,sent_at,next_attempt_at,profiles:user_id(full_name),leads:lead_id(name)", { count: "exact" }).in("channel", channel ? [channel] : CH).order("created_at", { ascending: false }).range(from, to);
  if (status) q = q.eq("status", status);
  const [{ data, count }, { count: waiting }, { count: failed }] = await Promise.all([q, db.from("notifications").select("id", { count: "exact", head: true }).in("channel", CH).eq("status", "queued"), db.from("notifications").select("id", { count: "exact", head: true }).in("channel", CH).eq("status", "failed")]);
  const wa = whatsappConfigured(), em = emailConfigured();
  return (<div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-3xl font-bold">Message outbox</h1><form action={sendQueuedNow}><Button variant="outline">Send queued messages now</Button></form></div>
    <div className="grid gap-3 text-sm sm:grid-cols-4"><div className="rounded-xl bg-white p-4"><div className="text-navy/60">WhatsApp</div><b className={wa ? "text-green-700" : "text-rojo"}>{wa ? "Configured" : "Not configured"}</b></div><div className="rounded-xl bg-white p-4"><div className="text-navy/60">Email</div><b className={em ? "text-green-700" : "text-rojo"}>{em ? "Configured" : "Not configured"}</b></div><div className="rounded-xl bg-white p-4"><div className="text-navy/60">Waiting</div><b>{waiting ?? 0}</b></div><div className="rounded-xl bg-white p-4"><div className="text-navy/60">Failed</div><b className={failed ? "text-rojo" : ""}>{failed ?? 0}</b></div></div>
    {(!wa || !em) && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{[!wa && "WhatsApp", !em && "Email"].filter(Boolean).join(" and ")} {(!wa && !em) ? "are" : "is"} not configured, so those messages stay queued and nothing is sent. Add the credentials in your environment (see Settings).</p>}
    <div className="flex flex-wrap gap-2 text-sm"><Link href="/admin/outbox" className={`rounded-full px-3 py-1 ${!status && !channel ? "bg-navy text-white" : "bg-white"}`}>All</Link>{ST.map((s) => <Link key={s} href={`/admin/outbox?status=${s}${channel ? `&channel=${channel}` : ""}`} className={`rounded-full px-3 py-1 ${status === s ? "bg-navy text-white" : "bg-white"}`}>{s}</Link>)}<span className="mx-1 text-navy/30">|</span>{CH.map((c) => <Link key={c} href={`/admin/outbox?channel=${c}${status ? `&status=${status}` : ""}`} className={`rounded-full px-3 py-1 ${channel === c ? "bg-navy text-white" : "bg-white"}`}>{c}</Link>)}</div>
    {!data?.length ? <EmptyState title="No messages" /> : <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Created</th><th>To</th><th>Channel</th><th>Event</th><th>Status</th><th>Tries</th><th>Error</th><th /></tr></thead>
      <tbody>{data.map((n: any) => <tr key={n.id} className="border-b align-top"><td className="p-3 whitespace-nowrap">{fmt(n.created_at)}</td><td>{n.profiles?.full_name ?? n.leads?.name ?? "—"}</td><td>{n.channel}</td><td>{n.template}</td><td className={n.status === "failed" ? "font-semibold text-rojo" : ""}>{n.status}</td><td>{n.attempts}</td><td className="max-w-xs text-xs text-navy/60">{n.last_error}</td><td>{n.status === "failed" && <form action={retryNotification}><input type="hidden" name="id" value={n.id} /><Button size="sm" variant="outline">Retry</Button></form>}</td></tr>)}</tbody></table></div>}
    <Pagination page={page} total={count ?? 0} base="/admin/outbox" params={{ status, channel }} /></div>);
}
