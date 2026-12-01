import { NextResponse } from "next/server";
import { requestIsSameOrigin } from "@/lib/csrf";
import { z } from "zod";
import { getSession } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyCheckoutSignature } from "@/lib/payments/signature";
import { settleRazorpay } from "@/lib/payments/settle";
import { razorpayConfigured } from "@/lib/payments/razorpay";
import { audit } from "@/lib/audit";

const body = z.object({ razorpay_order_id: z.string().min(5).max(64), razorpay_payment_id: z.string().min(5).max(64), razorpay_signature: z.string().min(10).max(200) });
/** Browser callback. It is only a HINT: signature is checked, then Razorpay's API confirms status+amount before anything is marked paid. */
export async function POST(req: Request) {
  if (!requestIsSameOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!razorpayConfigured()) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  const s = await getSession(); if (!s?.profile?.is_active || !s.roles.includes("student")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const p = body.safeParse(await req.json().catch(() => null)); if (!p.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const db = createAdminClient();
  // The order must belong to the logged-in student.
  const [{ data: tx }, { data: me }] = await Promise.all([
    db.from("payment_transactions").select("payments:payment_id(student_id)").eq("razorpay_order_id", p.data.razorpay_order_id).maybeSingle(),
    db.from("students").select("id").eq("profile_id", s.user.id).maybeSingle(),
  ]);
  if (!tx || !me || (tx as any).payments?.student_id !== me.id) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (!verifyCheckoutSignature(p.data.razorpay_order_id, p.data.razorpay_payment_id, p.data.razorpay_signature, process.env.RAZORPAY_KEY_SECRET!)) {
    await audit(s.user.id, "payment_bad_signature", "payment", p.data.razorpay_order_id);
    return NextResponse.json({ error: "Payment signature invalid." }, { status: 400 });
  }
  const r = await settleRazorpay(p.data.razorpay_order_id, p.data.razorpay_payment_id, p.data.razorpay_signature).catch(() => ({ ok: false as const, reason: "gateway_error" }));
  if (r.ok) return NextResponse.json({ status: "verified" });
  return NextResponse.json({ status: "pending", reason: r.reason }, { status: r.reason.startsWith("gateway") ? 202 : 400 });   // webhook finalises late captures
}
