import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination, pageParam, range } from "@/components/shared/pagination";
import { decideDemo } from "@/lib/actions-crm";
import { fmt } from "@/lib/time";
import { requireRole } from "@/lib/permissions";
const ST = ["requested", "confirmed", "completed", "no_show", "cancelled"];
export default async function Demos({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  await requireRole("admin");
  const sp = await searchParams; const page = pageParam(sp.page); const [from, to] = range(page); const status = ST.includes(sp.status ?? "") ? sp.status! : "";
  let q = createAdminClient().from("demo_bookings").select("id,lead_id,name,phone,email,course,mode,preferred_at,status,meeting_url,leads:lead_id(whatsapp_consent_at)", { count: "exact" }).order("preferred_at", { ascending: status === "requested" || status === "confirmed" }).range(from, to);
  if (status) q = q.eq("status", status); const { data, count } = await q;
  return (<div className="space-y-4"><h1 className="text-3xl font-bold">Demo bookings</h1>
    <div className="flex flex-wrap gap-2 text-sm"><Link href="/admin/demos" className={`rounded-full px-3 py-1 ${!status ? "bg-navy text-white" : "bg-white"}`}>All</Link>{ST.map((s) => <Link key={s} href={`/admin/demos?status=${s}`} className={`rounded-full px-3 py-1 ${status === s ? "bg-navy text-white" : "bg-white"}`}>{s.replace("_", " ")}</Link>)}</div>
    {!data?.length ? <EmptyState title="No demo bookings" hint="Bookings from the website's “Book a free demo” page appear here." /> : <ul className="space-y-3">{data.map((d: any) => (
      <li key={d.id} className="rounded-xl bg-white p-4 text-sm"><div className="flex flex-wrap justify-between gap-2"><div><b className="text-navy">{d.name}</b> · {d.phone}{d.email && ` · ${d.email}`}<div className="text-navy/70">{fmt(d.preferred_at)} · {d.course ?? "any level"} · {d.mode ?? "any mode"}{d.leads?.whatsapp_consent_at && <span className="ml-2 text-xs text-green-700">WA✓</span>}</div></div><span className="h-fit rounded bg-ivory px-2 py-0.5 text-xs">{d.status.replace("_", " ")}</span></div>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          {d.status === "requested" && <form action={decideDemo} className="flex items-end gap-2"><input type="hidden" name="id" value={d.id} /><input type="hidden" name="action" value="confirm" /><label className="text-xs text-navy">Meeting link (https, optional)<input name="meeting_url" type="url" className="mt-1 block h-9 w-64 rounded-md border border-navy/20 px-2" /></label><Button size="sm">Confirm &amp; notify</Button></form>}
          {["requested", "confirmed"].includes(d.status) && (["complete", "no_show", "cancel"] as const).map((a) => <form key={a} action={decideDemo}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="action" value={a} /><Button size="sm" variant="outline">{a === "complete" ? "Mark completed" : a === "no_show" ? "No-show" : "Cancel"}</Button></form>)}
          {d.lead_id && <Link className="text-brand underline" href={`/admin/leads/${d.lead_id}`}>Open lead</Link>}</div></li>))}</ul>}
    <Pagination page={page} total={count ?? 0} base="/admin/demos" params={{ status }} /></div>);
}
