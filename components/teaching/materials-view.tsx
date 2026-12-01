import { createAdminClient } from "@/lib/supabase/admin";
import { manageableBatches, isAdmin, scopedBatchIds, type Sess } from "@/lib/server/guards";
import { ActionForm } from "@/components/forms/action-form";
import { DirectUpload } from "@/components/forms/direct-upload";
import { Field, TextArea, Select, Check } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { uploadMaterial, toggleMaterial, deleteMaterial } from "@/lib/actions-teaching";
import { PREVIEWABLE, type FileKind } from "@/lib/storage";

export async function MaterialsView({ s }: { s: Sess }) {
  const db = createAdminClient();
  const batches = await manageableBatches(s);
  const { data: lessons } = await db.from("lessons").select("id,title,course_modules:module_id(title,courses:course_id(level))").order("title");
  let q = db.from("materials").select("id,title,file_type,is_published,allow_download,created_at,uploaded_by,material_batches(batches:batch_id(name)),lessons:lesson_id(title)").order("created_at", { ascending: false }).limit(100);
  if (!isAdmin(s)) {
    const scope = (await scopedBatchIds(s)) ?? [];
    const { data: mb } = scope.length ? await db.from("material_batches").select("material_id").in("batch_id", scope) : { data: [] as { material_id: string }[] };
    const ids = [...new Set((mb ?? []).map((r) => r.material_id))];
    q = q.or(ids.length ? `uploaded_by.eq.${s.user.id},id.in.(${ids.join(",")})` : `uploaded_by.eq.${s.user.id}`);
  }
  const { data: mats } = await q;
  return (<div className="space-y-8"><h1 className="text-3xl font-bold">Study materials</h1>
    <ActionForm action={uploadMaterial} submit="Upload material" className="max-w-2xl space-y-4 rounded-xl bg-white p-6">
      <Field label="Title" name="title" required /><TextArea label="Description" name="description" rows={2} />
      <Select label="Lesson (optional)" name="lesson_id" empty="Not linked to a lesson" options={(lessons ?? []).map((l: any) => ({ value: l.id, label: `${l.course_modules?.courses?.level} › ${l.course_modules?.title} › ${l.title}` }))} />
      <fieldset><legend className="mb-1 text-sm font-medium text-navy">Assign to batches</legend><div className="grid gap-1 md:grid-cols-2">{batches.map((b) => <Check key={b.id} label={`${b.courses?.level} · ${b.name}`} name="batch_ids" value={b.id} />)}{!batches.length && <p className="text-sm text-navy/60">No batches available.</p>}</div></fieldset>
      <DirectUpload bucket="materials" label="File (PDF, DOCX, PPTX, image, audio, video)" accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg,.webp,.gif,.mp3,.wav,.m4a,.ogg,.webm,.mp4,.mov" />
      <div className="flex gap-6"><Check label="Publish now" name="is_published" /><Check label="Students may download" name="allow_download" defaultChecked /></div></ActionForm>
    {!mats?.length ? <EmptyState title="No materials uploaded yet" /> :
      <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left text-sm"><thead className="border-b text-navy/60"><tr><th className="p-3">Title</th><th>Type</th><th>Batches</th><th>Status</th><th /></tr></thead>
        <tbody>{mats.map((m: any) => <tr key={m.id} className="border-b"><td className="p-3">{m.title}<div className="text-xs text-navy/50">{m.lessons?.title}</div></td><td>{m.file_type}</td><td>{(m.material_batches ?? []).map((x: any) => x.batches?.name).join(", ")}</td><td>{m.is_published ? "Published" : "Draft"}{!m.allow_download && " · view-only"}</td>
          <td className="space-x-2 whitespace-nowrap">{PREVIEWABLE.includes(m.file_type as FileKind) && <a className="text-brand underline" target="_blank" href={`/api/files/material/${m.id}`}>Preview</a>}<a className="text-brand underline" href={`/api/files/material/${m.id}?dl=1`}>Download</a>
            {(isAdmin(s) || m.uploaded_by === s.user.id) && <><form action={toggleMaterial} className="inline"><input type="hidden" name="id" value={m.id} /><Button size="sm" variant="outline">{m.is_published ? "Unpublish" : "Publish"}</Button></form>
            <form action={deleteMaterial} className="inline"><input type="hidden" name="id" value={m.id} /><Button size="sm" variant="ghost">Delete</Button></form></>}</td></tr>)}</tbody></table></div>}</div>);
}
