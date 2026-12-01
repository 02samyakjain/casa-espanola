import { NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { getSession } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { academy } from "@/lib/academy";
import { pdfSafe } from "@/lib/pdf";

/** Receipt PDF. Row is fetched with the caller's RLS client: students see own, parents see their child's, admins all. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const s = await getSession(); if (!s?.profile?.is_active) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const supabase = await createClient();
  const { data: r } = await supabase.from("payment_receipts").select("receipt_no,issued_at,payments:payment_id(amount,method,reference,paid_on,state,student_invoices:invoice_id(invoice_no,total_amount,amount_paid),students:student_id(student_code,profiles:profile_id(full_name)))").eq("id", id).maybeSingle();
  const p: any = (r as any)?.payments; if (!r || !p) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const doc = await PDFDocument.create(); const page = doc.addPage([420, 595]);
  const f = await doc.embedFont(StandardFonts.Helvetica), b = await doc.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(0.063, 0.169, 0.341), red = rgb(0.847, 0.29, 0.29); let y = 550;
  page.drawRectangle({ x: 0, y: 520, width: 420, height: 75, color: navy });
  page.drawText(academy.name, { x: 30, y: 558, size: 20, font: b, color: rgb(1, 1, 1) });
  page.drawText(academy.tagline, { x: 30, y: 538, size: 10, font: f, color: rgb(0.9, 0.9, 0.9) });
  y = 490; page.drawText("PAYMENT RECEIPT", { x: 30, y, size: 14, font: b, color: red });
  const rows: [string, string][] = [["Receipt no.", r.receipt_no], ["Date", new Date(r.issued_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })],
    ["Student", `${p.students?.profiles?.full_name ?? ""} (${p.students?.student_code ?? ""})`], ["Invoice", p.student_invoices?.invoice_no ?? ""], ["Method", String(p.method).replace("_", " ")], ["Reference", p.reference ?? "-"],
    ["Amount received", `INR ${Number(p.amount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`], ["Invoice paid to date", `INR ${Number(p.student_invoices?.amount_paid ?? 0).toLocaleString("en-IN")} of ${Number(p.student_invoices?.total_amount ?? 0).toLocaleString("en-IN")}`]];
  y -= 30; for (const [k, v] of rows) { page.drawText(k, { x: 30, y, size: 10, font: f, color: rgb(0.4, 0.4, 0.4) }); page.drawText(pdfSafe(b, String(v)).slice(0, 48), { x: 160, y, size: 11, font: b, color: navy }); y -= 24; }
  if (p.state === "refunded") page.drawText("REFUNDED", { x: 110, y: 250, size: 48, font: b, color: red, rotate: { type: "degrees" as any, angle: 20 }, opacity: 0.35 });
  page.drawText(pdfSafe(f, [academy.address, academy.phone, academy.email].filter(Boolean).join("  |  ")).slice(0, 80), { x: 30, y: 40, size: 8, font: f, color: rgb(0.4, 0.4, 0.4) });
  page.drawText("This is a computer-generated receipt.", { x: 30, y: 28, size: 8, font: f, color: rgb(0.4, 0.4, 0.4) });
  return new Response(Buffer.from(await doc.save()), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${r.receipt_no}.pdf"` } });
}
