"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { fail, done, type ActionState } from "@/lib/action-state";
import { buildInstallments, toPaise } from "@/lib/fees";
import { markVerified } from "@/lib/payments/settle";
import { refundPayment as rzRefund } from "@/lib/payments/razorpay";
import { getSetting } from "@/lib/settings";

const db = () => createAdminClient();
const obj = (fd: FormData) => Object.fromEntries(fd);
const uuid = z.string().uuid();
const issue = (e: z.ZodError) => `${e.issues[0]?.path.join(".") || "Form"}: ${e.issues[0]?.message}`;
const paths = (id: string) => { revalidatePath("/admin/fees"); revalidatePath(`/admin/fees/${id}`); revalidatePath("/student/fees"); revalidatePath("/parent"); };

export async function createInvoice(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = z.object({ student_id: uuid, batch_id: uuid.optional().or(z.literal("")), total: z.coerce.number().positive().max(1_000_000), installments: z.coerce.number().int().min(1).max(24), first_due: z.string().date(), interval_days: z.coerce.number().int().min(7).max(120) }).safeParse(obj(fd));
  if (!p.success) return fail(issue(p.error));
  const items = buildInstallments(p.data.total, p.data.installments, p.data.first_due, p.data.interval_days);
  const { data: inv, error } = await db().from("student_invoices").insert({ student_id: p.data.student_id, batch_id: p.data.batch_id || null, total_amount: p.data.total, due_date: items[items.length - 1].due_date }).select("id").single();
  if (error) return fail("Could not create the invoice.");
  const { error: e2 } = await db().from("invoice_items").insert(items.map((i) => ({ ...i, invoice_id: inv.id })));
  if (e2) { await db().from("student_invoices").delete().eq("id", inv.id); return fail("Could not create the installments."); }
  await db().rpc("recompute_invoice", { p_invoice: inv.id });
  await audit(s.user.id, "create", "invoice", inv.id, { total: p.data.total, installments: p.data.installments });
  revalidatePath("/admin/fees"); redirect(`/admin/fees/${inv.id}`);
}
export async function cancelInvoice(fd: FormData) {
  const s = await requireRole("admin"); const id = uuid.parse(fd.get("id"));
  const { count } = await db().from("payments").select("id", { count: "exact", head: true }).eq("invoice_id", id).in("state", ["verified", "pending_verification"]);
  if (count) return;                                                   // money involved: must be refunded/rejected first
  await db().from("student_invoices").update({ status: "cancelled" }).eq("id", id);
  await audit(s.user.id, "cancel", "invoice", id); paths(id);
}

const manual = z.object({ invoice_id: uuid, method: z.enum(["cash", "upi", "bank_transfer"]), amount: z.coerce.number().positive().max(1_000_000), paid_on: z.string().date(), reference: z.string().trim().max(80).optional(), notes: z.string().trim().max(300).optional() });
export async function recordManualPayment(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = manual.safeParse(obj(fd)); if (!p.success) return fail(issue(p.error));
  if (p.data.method !== "cash" && !p.data.reference) return fail("A UPI / bank reference number is required.");
  if (p.data.paid_on > new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })) return fail("Payment date cannot be in the future.");
  const { data: inv } = await db().from("student_invoices").select("student_id,total_amount,status").eq("id", p.data.invoice_id).single();
  if (!inv || ["cancelled", "paid"].includes(inv.status)) return fail("This invoice cannot accept payments.");
  const { data: live } = await db().from("payments").select("amount").eq("invoice_id", p.data.invoice_id).in("state", ["verified", "pending_verification"]);
  const committed = (live ?? []).reduce((a, r) => a + Number(r.amount), 0);
  if (toPaise(committed + p.data.amount) > toPaise(Number(inv.total_amount))) return fail(`Amount exceeds the remaining balance of ₹${(Number(inv.total_amount) - committed).toFixed(2)} (including payments awaiting verification).`);
  if (p.data.reference) { const { count } = await db().from("payments").select("id", { count: "exact", head: true }).eq("method", p.data.method).eq("reference", p.data.reference).neq("state", "rejected"); if (count) return fail("This reference number is already recorded."); }
  const { data, error } = await db().from("payments").insert({ invoice_id: p.data.invoice_id, student_id: inv.student_id, method: p.data.method, amount: p.data.amount, paid_on: p.data.paid_on, reference: p.data.reference || null, notes: p.data.notes || null, state: "pending_verification", recorded_by: s.user.id }).select("id").single();
  if (error) return fail("Could not record the payment.");
  await audit(s.user.id, "record_manual_payment", "payment", data.id, { amount: p.data.amount, method: p.data.method }); paths(p.data.invoice_id);
  return done("Payment recorded and waiting for verification by another staff member.");
}
/** Four-eyes control: the verifier must not be the recorder (unless the academy enabled it in Settings; the database enforces it too). */
export async function decideManualPayment(fd: FormData) {
  const s = await requireRole("admin");
  const p = z.object({ id: uuid, decision: z.enum(["approve", "reject"]), note: z.string().trim().max(300).optional() }).parse(obj(fd));
  const { data: pay } = await db().from("payments").select("id,invoice_id,state,recorded_by,method").eq("id", p.id).maybeSingle();
  if (!pay || pay.state !== "pending_verification" || pay.method === "razorpay") return;
  if (pay.recorded_by === s.user.id && (await getSetting("allow_self_verify")) !== "true") return;
  if (p.decision === "approve") await markVerified(p.id, { verifiedBy: s.user.id });
  else await db().from("payments").update({ state: "rejected", verified_by: s.user.id, verified_at: new Date().toISOString(), notes: p.note || "Rejected" }).eq("id", p.id).eq("state", "pending_verification");
  await audit(s.user.id, p.decision === "approve" ? "verify_manual_payment" : "reject_manual_payment", "payment", p.id); paths(pay.invoice_id);
}
/** Full refunds only. Online: refund is issued through Razorpay's API. Offline: admin records that cash/transfer was returned. */
export async function refundPayment(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole("admin");
  const p = z.object({ id: uuid, reason: z.string().trim().min(3, "Give a reason").max(300) }).safeParse(obj(fd)); if (!p.success) return fail(issue(p.error));
  const { data: pay } = await db().from("payments").select("id,invoice_id,amount,method,state,payment_transactions(razorpay_payment_id)").eq("id", p.data.id).maybeSingle();
  if (!pay || pay.state !== "verified") return fail("Only verified payments can be refunded.");
  if (pay.method === "razorpay") {
    const rpId = (pay as any).payment_transactions?.[0]?.razorpay_payment_id; if (!rpId) return fail("Gateway payment id missing.");
    try { const r = await rzRefund(rpId, toPaise(Number(pay.amount)), { reason: p.data.reason, payment_id: pay.id });
      await db().from("payment_transactions").update({ refund_id: r.id, refund_amount: Number(pay.amount) }).eq("razorpay_payment_id", rpId);
    } catch (e: any) { return fail(`Refund failed at the gateway: ${e.message}`); }
  }
  await db().from("payments").update({ state: "refunded", notes: `Refunded: ${p.data.reason}` }).eq("id", pay.id).eq("state", "verified");
  await audit(s.user.id, "refund", "payment", pay.id, { amount: pay.amount, reason: p.data.reason, method: pay.method }); paths(pay.invoice_id);
  return done(pay.method === "razorpay" ? "Refund issued through Razorpay." : "Refund recorded.");
}
