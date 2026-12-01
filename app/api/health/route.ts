import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
/** Uptime-monitor endpoint. Reveals only whether the database answers; no versions, no config. */
export async function GET() {
  let db = false; try { const { error } = await createAdminClient().from("courses").select("id", { head: true, count: "exact" }).limit(1); db = !error; } catch { db = false; }
  return NextResponse.json({ status: db ? "ok" : "degraded", db }, { status: db ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
