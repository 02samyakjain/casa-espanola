import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/shared/empty-state";
import { PREVIEWABLE, type FileKind } from "@/lib/storage";
import { requireRole } from "@/lib/permissions";
export default async function StudentMaterials() {
  await requireRole("student");
  const supabase = await createClient();   // RLS: only published materials assigned to my batches
  const { data } = await supabase.from("materials").select("id,title,description,file_type,allow_download,lessons:lesson_id(title,course_modules:module_id(title,courses:course_id(level,name)))").order("created_at", { ascending: false });
  const groups = new Map<string, any[]>();
  (data ?? []).forEach((m: any) => { const l = m.lessons; const key = l ? `${l.course_modules?.courses?.level} › ${l.course_modules?.title} › ${l.title}` : "General"; groups.set(key, [...(groups.get(key) ?? []), m]); });
  return (<div className="space-y-6"><h1 className="text-3xl font-bold">Study materials</h1>
    {!data?.length ? <EmptyState title="No materials yet" hint="Your teacher will publish materials for your batch here." /> :
      [...groups].map(([g, items]) => <section key={g}><h2 className="mb-2 text-lg text-navy">{g}</h2><ul className="space-y-2">{items.map((m) => (
        <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-4"><div><div className="font-medium">{m.title}</div><div className="text-xs uppercase text-navy/50">{m.file_type}</div>{m.description && <p className="text-sm text-navy/70">{m.description}</p>}</div>
          <div className="flex gap-3 text-sm">{PREVIEWABLE.includes(m.file_type as FileKind) && <a className="text-brand underline" target="_blank" href={`/api/files/material/${m.id}`}>Preview</a>}{m.allow_download ? <a className="text-brand underline" href={`/api/files/material/${m.id}?dl=1`}>Download</a> : <span className="text-navy/40">View only</span>}</div></li>))}</ul></section>)}</div>);
}
