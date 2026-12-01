import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
/** Receives browser CSP violation reports (used while the policy is in report-only mode). Check your host's logs for "CSP violation". */
export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!(await rateLimit(`csp:${ip}`, 30, 60_000))) return new NextResponse(null, { status: 429 });
  const text = (await req.text()).slice(0, 4000);
  try { const r = JSON.parse(text)["csp-report"] ?? {}; console.warn("CSP violation", JSON.stringify({ directive: r["violated-directive"], blocked: r["blocked-uri"], page: r["document-uri"], source: r["source-file"] })); } catch { /* ignore junk */ }
  return new NextResponse(null, { status: 204 });
}
