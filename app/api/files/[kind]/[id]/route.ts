import { NextResponse } from "next/server";
import { getSession } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { signedUrl, kindOf, PREVIEWABLE } from "@/lib/storage";

/** GET /api/files/{material|submission|reference}/{id}?dl=1
 *  The row is read with the CALLER's RLS-scoped client: if RLS hides it, there is no file. Then a 60s signed URL is minted. */
const MAP = {
  material:   { table: "materials",   bucket: "materials",   col: "storage_path" },
  submission: { table: "submissions", bucket: "submissions", col: "file_path" },
  reference:  { table: "assignments", bucket: "reference",   col: "reference_path" },
  speaking:   { table: "speaking_submissions", bucket: "speaking", col: "audio_path" },
} as const;

export async function GET(req: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const cfg = MAP[kind as keyof typeof MAP];
  if (!cfg || !/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const s = await getSession();
  if (!s || !s.profile?.is_active) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const supabase = await createClient();
  const select = kind === "material" ? "storage_path,allow_download" : cfg.col;
  const { data: row } = await supabase.from(cfg.table).select(select).eq("id", id).maybeSingle();
  const path = (row as any)?.[cfg.col] as string | undefined;
  if (!row || !path) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const wantsDownload = new URL(req.url).searchParams.get("dl") === "1";
  const isStaff = s.roles.includes("admin") || s.roles.includes("teacher");
  if (kind === "material" && !isStaff && wantsDownload && !(row as any).allow_download) return NextResponse.json({ error: "Download disabled for this material" }, { status: 403 });
  const k = kindOf(path);
  if (!wantsDownload && k && !PREVIEWABLE.includes(k)) return NextResponse.json({ error: "Preview not supported; download instead" }, { status: 415 });
  const url = await signedUrl(cfg.bucket, path, { download: wantsDownload, filename: path.split("/").pop()?.replace(/^[0-9a-f-]{36}-/, "") });
  return url ? NextResponse.redirect(url) : NextResponse.json({ error: "File unavailable" }, { status: 404 });
}
