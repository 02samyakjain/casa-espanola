import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyWebhookSignature } from "@/lib/payments/signature";
import { settleRazorpay } from "@/lib/payments/settle";
import { audit } from "@/lib/audit";

export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  const raw = await req.text();   // signature is over the exact raw body
  if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature"), secret)) return NextResponse.json({ error: "Bad signature" }, { status: 400 });
  const eventId = req.headers.get("x-razorpay-event-id");
  if (!eventId) return NextResponse.json({ error: "Missing event id" }, { status: 400 });
  const db = createAdminClient();
  const { data: seen } = await db.from("webhook_events").select("event_id").eq("event_id", eventId).maybeSingle();
  if (seen) return NextResponse.json({ ok: true, duplicate: true });          // idempotent replay
  let evt: any; try { evt = JSON.parse(raw); } catch { return NextResponse.json({ error: "Bad JSON" }, { status: 400 }); }
  try {
    const pay = evt.payload?.payment?.entity, ref = evt.payload?.refund?.entity;
    if ((evt.event === "payment.captured" || evt.event === "order.paid") && pay?.order_id && pay?.id) {
      const r = await settleRazorpay(pay.order_id, pay.id);
      if (!r.ok && r.reason !== "unknown_order") throw new Error(`settle:${r.reason}`);
    } else if (evt.event === "payment.failed" && pay?.order_id) {
      const { data: tx } = await db.from("payment_transactions").select("payment_id").eq("razorpay_order_id", pay.order_id).maybeSingle();
      if (tx) await db.from("payments").update({ state: "failed", notes: String(pay.error_description ?? "Payment failed").slice(0, 300) }).eq("id", tx.payment_id).eq("state", "created");
    } else if ((evt.event === "refund.processed" || evt.event === "refund.created") && ref?.payment_id) {
      const { data: tx } = await db.from("payment_transactions").select("id,payment_id,payments:payment_id(amount)").eq("razorpay_payment_id", ref.payment_id).maybeSingle();
      if (tx) {
        await db.from("payment_transactions").update({ refund_id: ref.id, refund_amount: ref.amount / 100 }).eq("id", tx.id);
        if (evt.event === "refund.processed" && Math.round(Number((tx as any).payments.amount) * 100) <= ref.amount) await db.from("payments").update({ state: "refunded" }).eq("id", tx.payment_id);
      }
    }
    await db.from("webhook_events").insert({ event_id: eventId, provider: "razorpay", payload: evt });
    return NextResponse.json({ ok: true });
  } catch (e) {
    await audit("system", "webhook_error", "webhook", eventId, { error: String(e) });
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });   // Razorpay retries; settlement is idempotent
  }
}
