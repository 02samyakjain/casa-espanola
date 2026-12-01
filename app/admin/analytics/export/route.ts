import { requireRole } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { audit } from "@/lib/audit";
import { toCsv } from "@/lib/csv";
const REPORTS: Record<string, { fn: string; head: string[]; cols: string[] }> = {
  monthly: { fn: "analytics_monthly", head: ["Month", "New students", "New leads", "Conversions", "Net collections (INR)"], cols: ["month", "new_students", "new_leads", "conversions", "net_collections"] },
  sources: { fn: "analytics_lead_sources", head: ["Source", "Leads", "Converted", "Lost", "Open"], cols: ["source", "total", "converted", "lost", "open"] },
  batches: { fn: "analytics_batch_health", head: ["Batch", "Level", "Teacher", "Enrolled", "Capacity", "Attendance %", "Homework %", "Exam avg %"], cols: ["batch_name", "level", "teacher", "enrolled", "capacity", "attendance_pct", "homework_pct", "exam_avg_pct"] },
  aging: { fn: "analytics_fee_aging", head: ["Bucket", "Invoices", "Amount (INR)"], cols: ["bucket", "invoices", "amount"] },
};
export async function GET(req: Request) {
  const s = await requireRole("admin"); const key = new URL(req.url).searchParams.get("report") ?? ""; const r = REPORTS[key]; if (!r) return new Response("Unknown report", { status: 400 });
  const { data, error } = await (await createClient()).rpc(r.fn, key === "monthly" ? { p_months: 12 } : {}); if (error) return new Response("Report unavailable", { status: 500 });
  await audit(s.user.id, "export", `analytics_${key}`, undefined, { rows: data?.length ?? 0 });
  return new Response(toCsv([r.head, ...(data ?? []).map((row: any) => r.cols.map((c) => row[c]))]), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${key}-report.csv"`, "Cache-Control": "no-store" } });
}
