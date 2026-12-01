import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { queueInApp } from "@/lib/notify";
import { toPaise } from "@/lib/fees";
import { fetchPayment, capturePayment } from "@/lib/payments/razorpay";

const db = () => createAdminClient();
export type SettleResult = { ok: true; already?: boolean } | { ok: false; reason: string };

/** Single place a payment becomes 'verified'. Idempotent, amount-checked, and never driven by client claims. */
export async function markVerified(paymentId: string, by: { verifiedBy?: string | null; reference?: string | null }): Promise<SettleResult> {
  const { data: p } = await db().from("payments").select("id,invoice_id,student_id,amount,state,method,students:student_id(profile_id)").eq("id", paymentId).maybeSingle();
  if (!p) return { ok: false, reason: "payment_not_found" };
  if (p.state === "verified") return { ok: true, already: true };
  if (!["created", "failed", "pending_verification"].includes(p.state)) return { ok: false, reason: `bad_state_${p.state}` };
  // Never collect more than the invoice total.
  const [{ data: inv }, { data: others }] = await Promise.all([
    db().from("student_invoices").select("total_amount,status").eq("id", p.invoice_id).single(),
    db().from("payments").select("amount").eq("invoice_id", p.invoice_id).eq("state", "verified"),
  ]);
  const already = (others ?? []).reduce((a, r) => a + Number(r.amount), 0);
  if (!inv || inv.status === "cancelled" || toPaise(already + Number(p.amount)) > toPaise(Number(inv.total_amount))) return { ok: false, reason: "exceeds_invoice_total" };
  // Compare-and-set: only one caller can flip the state.
  const { data: flipped } = await db().from("payments").update({ state: "verified", verified_at: new Date().toISOString(), verified_by: by.verifiedBy ?? null, paid_on: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), ...(by.reference ? { reference: by.reference } : {}) })
    .eq("id", paymentId).eq("state", p.state).select("id");
  if (!flipped?.length) return { ok: true, already: true };
  await db().from("payment_receipts").upsert({ payment_id: paymentId }, { onConflict: "payment_id", ignoreDuplicates: true });
  const profile = (p as any).students?.profile_id;
  if (profile) await queueInApp([profile], "payment_success", { amount: p.amount, invoice_id: p.invoice_id, payment_id: paymentId });
  await audit(by.verifiedBy ?? profile ?? "system", "payment_verified", "payment", paymentId, { amount: p.amount, method: p.method });
  return { ok: true };
}

/** Confirms a Razorpay payment WITH Razorpay (not the browser), then settles. Used by the checkout callback and the webhook. */
export async function settleRazorpay(orderId: string, paymentId: string, signature?: string): Promise<SettleResult> {
  const { data: tx } = await db().from("payment_transactions").select("id,payment_id,razorpay_payment_id,payments:payment_id(amount,state)").eq("razorpay_order_id", orderId).maybeSingle();
  if (!tx) return { ok: false, reason: "unknown_order" };
  const pay = (tx as any).payments as { amount: number; state: string };
  if (pay.state === "verified") return { ok: true, already: true };
  let rp = await fetchPayment(paymentId);
  if (rp.order_id !== orderId) return { ok: false, reason: "order_mismatch" };
  if (rp.status === "authorized") rp = await capturePayment(paymentId, rp.amount);
  if (rp.status !== "captured") return { ok: false, reason: `gateway_status_${rp.status}` };
  if (rp.amount !== toPaise(Number(pay.amount)) || rp.currency !== "INR") { await audit("system", "payment_amount_mismatch", "payment", tx.payment_id, { gateway: rp.amount, expected: pay.amount }); return { ok: false, reason: "amount_mismatch" }; }
  const { error } = await db().from("payment_transactions").update({ razorpay_payment_id: paymentId, razorpay_signature: signature ?? null, raw: rp as any }).eq("id", tx.id);
  if (error) return { ok: false, reason: "payment_id_already_used" };   // unique(razorpay_payment_id) blocks replay on another order
  return markVerified(tx.payment_id, { reference: paymentId });
}
