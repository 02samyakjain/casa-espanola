import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
export const metadata: Metadata = { title: "Certificate verification", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default async function VerifyResult({ params }: { params: Promise<{ no: string }> }) {
  const no = decodeURIComponent((await params).no).trim().toUpperCase(); const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  let state: "limited" | "invalid" | "notfound" | "valid" | "revoked" = "notfound"; let row: any = null;
  if (!await rateLimit(`verify:${ip}`, 20, 60_000)) state = "limited";
  else if (!/^CE-CERT-\d{4}-\d{5}-[0-9A-F]{6}$/.test(no)) state = "invalid";
  else { const { data } = await (await createClient()).rpc("verify_certificate", { p_no: no }); row = data?.[0]; state = !row ? "notfound" : row.valid ? "valid" : "revoked"; }
  return (<main className="mx-auto max-w-lg px-4 py-16"><h1 className="mb-6 text-4xl font-bold">Certificate verification</h1>
    {state === "valid" && <div className="rounded-xl border-2 border-green-600 bg-white p-6"><p className="mb-2 text-lg font-semibold text-green-700">✔ This certificate is genuine</p><dl className="space-y-1 text-sm"><div><dt className="inline text-navy/60">Awarded to: </dt><dd className="inline font-medium">{row.student_name}</dd></div><div><dt className="inline text-navy/60">Course: </dt><dd className="inline font-medium">Spanish, Level {row.level}</dd></div><div><dt className="inline text-navy/60">Completed on: </dt><dd className="inline font-medium">{row.completion_date}</dd></div><div><dt className="inline text-navy/60">Certificate no.: </dt><dd className="inline font-mono">{row.certificate_no}</dd></div></dl></div>}
    {state === "revoked" && <div className="rounded-xl border-2 border-rojo bg-white p-6"><p className="text-lg font-semibold text-rojo">✖ This certificate has been revoked and is no longer valid.</p></div>}
    {state === "notfound" && <div className="rounded-xl bg-white p-6">No certificate was found with that number. Check it and try again.</div>}
    {state === "invalid" && <div className="rounded-xl bg-white p-6">That is not a valid certificate number. It looks like CE-CERT-2027-00001-A1B2C3.</div>}
    {state === "limited" && <div className="rounded-xl bg-white p-6">Too many checks from your network. Please wait a minute and retry.</div>}
    <p className="mt-6 text-sm"><Link className="text-brand underline" href="/verify">Verify another certificate</Link></p></main>);
}
