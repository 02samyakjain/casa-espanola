import { NextResponse } from "next/server";
import { requestIsSameOrigin } from "@/lib/csrf";
import { z } from "zod";
import { getSession } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createOrder, razorpayConfigured } from "@/lib/payments/razorpay";
import { rateLimit } from "@/lib/rate-limit";
import { toPaise } from "@/lib/fees";

const body = z.object({ invoice_id: z.string().uuid(), amount: z.coerce.number().min(1).max(1_000_000) });
export async function POST(req: Request) {
  if (!requestIsSameOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!razorpayConfigured()) return NextResponse.json({ error: "Online payments are not configured yet. Please pay at the academy office." }, { status: 503 });
  const s = await getSession();
  if (!s?.profile?.is_active || !s.roles.includes("student")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!await rateLimit(`order:${s.user.id}`, 10, 10 * 60_000)) return NextResponse.json({ error: "Too many attempts. Try again shortly." }, { status: 429 });
  const p = body.safeParse(await req.json().catch(() => null)); if (!p.success) return NextResponse.json({ error: "Invalid amount." }, { status: 400 });
  const supabase = await createClient();   // RLS: students only see their own invoices
  const { data: inv } = await supabase.from("student_invoices").select("id,student_id,total_amount,amount_paid,status").eq("id", p.data.invoice_id).maybeSingle();
  if (!inv || ["paid", "cancelled", "refunded"].includes(inv.status)) return NextResponse.json({ error: "This invoice cannot be paid." }, { status: 400 });
  const balance = Number(inv.total_amount) - Number(inv.amount_paid);
  if (toPaise(p.data.amount) > toPaise(balance)) return NextResponse.json({ error: `Amount exceeds the balance of ₹${balance}.` }, { status: 400 });
  const db = createAdminClient();
  const { data: pay, error } = await db.from("payments").insert({ invoice_id: inv.id, student_id: inv.student_id, method: "razorpay", amount: p.data.amount, state: "created" }).select("id").single();
  if (error) return NextResponse.json({ error: "Could not start payment." }, { status: 500 });
  try {
    const order = await createOrder(p.data.amount, pay.id, { payment_id: pay.id, invoice_id: inv.id });
    await db.from("payment_transactions").insert({ payment_id: pay.id, razorpay_order_id: order.id });
    return NextResponse.json({ order_id: order.id, amount: order.amount, key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID });
  } catch (e) {
    await db.from("payments").update({ state: "failed", notes: "Order creation failed" }).eq("id", pay.id);
    return NextResponse.json({ error: "Payment gateway unavailable. Please try again." }, { status: 502 });
  }
}
