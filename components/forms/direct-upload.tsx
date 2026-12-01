"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { requestUpload } from "@/lib/actions-upload";
import { Label } from "@/components/ui/input";

/** Uploads straight to Supabase Storage (bypasses the 4.5 MB serverless body limit). Fills hidden `file_path` for the parent form. */
export function DirectUpload({ bucket, label = "File", accept, required = true }: { bucket: "materials" | "reference" | "submissions" | "speaking"; label?: string; accept?: string; required?: boolean }) {
  const [state, setState] = useState<{ s: "idle" | "up" | "ok" | "err"; msg?: string; path?: string }>({ s: "idle" });
  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    setState({ s: "up", msg: "Uploading…" });
    const t = await requestUpload(bucket, f.name);
    if ("error" in t && t.error) return setState({ s: "err", msg: t.error });
    const { error } = await createClient().storage.from(bucket).uploadToSignedUrl(t.path!, t.token!, f, { contentType: f.type || undefined });
    setState(error ? { s: "err", msg: "Upload failed (file too large or type not allowed)." } : { s: "ok", msg: `${f.name} uploaded`, path: t.path });
  }
  return (
    <div>
      <Label htmlFor={`up-${bucket}`}>{label}</Label>
      <input id={`up-${bucket}`} type="file" accept={accept} onChange={onPick} className="block w-full text-sm" />
      <input type="hidden" name="file_path" value={state.path ?? ""} required={required} />
      <p role="status" className={`mt-1 text-xs ${state.s === "err" ? "text-rojo" : "text-navy/60"}`}>{state.msg}</p>
    </div>
  );
}
