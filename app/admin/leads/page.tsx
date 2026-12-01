import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination, pageParam, range } from "@/components/shared/pagination";
import { STAGES, SOURCES, stageLabel, stageTone } from "@/lib/crm";
import { ACADEMY_TZ } from "@/lib/time";
type SP = { q?: string; stage?: string; source?: string; assigned?: string; due?: string; page?: string };
export default async function Leads({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireRole("admin"); const sp = await searchParams; const page = pageParam(sp.page); const [from, to] = range(page); const db = createAdminClient();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: ACADEMY_TZ }); const q = (sp.q ?? "").replace(/[%,()*\\]/g, "").trim().slice(0, 60);
  const stage = (STAGES as readonly string[]).includes(sp.stage ?? "") ? sp.stage! : ""; const source = (SOURCES as readonly string[]).includes(sp.source ?? "") ? sp.source! : "";
  const assigned = sp.assigned === "me" ? me.user.id : sp.assigned === "none" ? "none" : /^[0-9a-f-]{36}$/.test(sp.assigned ?? "") ? sp.assigned! : ""; const due = ["today", "overdue"].includes(sp.due ?? "") ? sp.due! : "";
  let query = db.from("leads").select("id,name,phone,email,interested_course,source,stage,follow_up_on,whatsapp_consent_at,assignee:assigned_to(full_name)", { count: "exact" }).order("created_at", { ascending: false }).range(from, to);
  if (q) { const d = q.replace(/\D/g, ""); query = query.or([`name.ilike.%${q}%`, `email.ilike.%${q}%`, d.length >= 4 ? `phone_normalized.ilike.%${d}%` : ""].filter(Boolean).join(",")); }
  if (stage) query = query.eq("stage", stage); if (source) query = query.eq("source", source);
  if (assigned === "none") query = query.is("assigned_to", null); else if (assigned) query = query.eq("assigned_to", assigned);
  if (due) query = due === "today" ? query.lte("follow_up_on", today).not("stage", "in", "(converted,lost)") : query.lt("follow_up_on", today).not("stage", "in", "(converted,lost)");
  const [{ data, count }, { data: all }] = await Promise.all([query, db.from("leads").select("stage").limit(10000)]);
  const counts = new Map<string, number>(); (all ?? []).forEach((l) => counts.set(l.stage, (counts.get(l.stage) ?? 0) + 1));
  const params = { q, stage, source, assigned: sp.assigned, due };
  return (<div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-3xl font-bold">Leads</h1><div className="flex gap-2"><Button asChild variant="outline"><Link href="/admin/demos">Demo bookings</Link></Button><Button asChild variant="accent"><Link href="/admin/leads/new">Add lead</Link></Button></div></div>
    <div className="flex flex-wrap gap-2 text-sm"><Link href="/admin/leads" className={`rounded-full px-3 py-1 ${!stage ? "bg-navy text-white" : "bg-white"}`}>All ({all?.length ?? 0})</Link>{STAGES.map((s) => <Link key={s} href={`/admin/leads?stage=${s}`} className={`rounded-full px-3 py-1 ${stage === s ? "bg-navy text-white" : "bg-white"}`}>{stageLabel(s)} ({counts.get(s) ?? 0})</Link>)}</div>
    <form className="flex flex-wrap items-end gap-2 rounded-xl bg-white p-3 text-sm"><input name="q" defaultValue={q} placeholder="Search name, phone, email…" className="h-9 w-56 rounded-md border border-navy/20 px-3" />
      <select name="source" defaultValue={source} className="h-9 rounded-md border border-navy/20 px-2"><option value="">Any source</option>{SOURCES.map((s) => <option key={s} value={s}>{stageLabel(s)}</option>)}</select>
      <select name="assigned" defaultValue={sp.assigned ?? ""} className="h-9 rounded-md border border-navy/20 px-2"><option value="">Anyone</option><option value="me">Assigned to me</option><option value="none">Unassigned</option></select>
      <select name="due" defaultValue={due} className="h-9 rounded-md border border-navy/20 px-2"><option value="">Any follow-up</option><option value="today">Due today or earlier</option><option value="overdue">Overdue</option></select>
      {stage && <input type="hidden" name="stage" value={stage} />}<Button size="sm">Filter</Button></form>
    {!data?.length ? <EmptyState title="No leads match" hint="Website enquiries, demo bookings and WhatsApp messages land here automatically." /> :
      <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Name</th><th>Phone</th><th>Course</th><th>Source</th><th>Stage</th><th>Assigned</th><th>Follow-up</th></tr></thead>
        <tbody>{data.map((l: any) => { const late = l.follow_up_on && l.follow_up_on <= today && !["converted", "lost"].includes(l.stage);
          return <tr key={l.id} className="border-b"><td className="p-3"><Link className="font-medium text-brand underline" href={`/admin/leads/${l.id}`}>{l.name}</Link>{l.whatsapp_consent_at && <span title="Agreed to WhatsApp" className="ml-1 text-xs text-green-700">WA✓</span>}</td><td>{l.phone}</td><td>{l.interested_course ?? "—"}</td><td>{l.source}</td><td><span className={`rounded px-2 py-0.5 text-xs ${stageTone[l.stage]}`}>{stageLabel(l.stage)}</span></td><td>{l.assignee?.full_name ?? "—"}</td><td className={late ? "font-semibold text-rojo" : ""}>{l.follow_up_on ?? "—"}</td></tr>; })}</tbody></table></div>}
    <Pagination page={page} total={count ?? 0} base="/admin/leads" params={params} /></div>);
}
