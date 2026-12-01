import { NextResponse } from "next/server";
import { getSession } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { signedUrl } from "@/lib/storage";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const s = await getSession(); if (!s?.profile?.is_active) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data: c } = await (await createClient()).from("certificates").select("pdf_path,approved_at,revoked_at,certificate_no").eq("id", id).maybeSingle();   // RLS: own / own child's / admin
  if (!c?.pdf_path || !c.approved_at) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (c.revoked_at) return NextResponse.json({ error: "This certificate has been revoked." }, { status: 410 });
  const url = await signedUrl("certificates", c.pdf_path, { download: true, filename: `${c.certificate_no}.pdf` }); return url ? NextResponse.redirect(url) : NextResponse.json({ error: "Unavailable" }, { status: 404 });
}
