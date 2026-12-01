import "server-only";
import { toPaise } from "@/lib/fees";

export const razorpayConfigured = () => !!(process.env.RAZORPAY_KEY_SECRET && process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);
const auth = () => "Basic " + Buffer.from(`${process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");

async function rz<T>(path: string, init?: RequestInit): Promise<T> {
  if (!razorpayConfigured()) throw new Error("RAZORPAY_NOT_CONFIGURED");
  const res = await fetch(`https://api.razorpay.com/v1${path}`, { ...init, headers: { Authorization: auth(), "Content-Type": "application/json", ...init?.headers }, cache: "no-store" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.description ?? `Razorpay error ${res.status}`);
  return json as T;
}
export type RzPayment = { id: string; order_id: string; amount: number; currency: string; status: "created" | "authorized" | "captured" | "refunded" | "failed"; amount_refunded?: number };
export const createOrder = (rupees: number, receipt: string, notes: Record<string, string>) =>
  rz<{ id: string; amount: number }>("/orders", { method: "POST", body: JSON.stringify({ amount: toPaise(rupees), currency: "INR", receipt: receipt.slice(0, 40), notes }) });
export const fetchPayment = (id: string) => rz<RzPayment>(`/payments/${encodeURIComponent(id)}`);
export const capturePayment = (id: string, paise: number) => rz<RzPayment>(`/payments/${encodeURIComponent(id)}/capture`, { method: "POST", body: JSON.stringify({ amount: paise, currency: "INR" }) });
export const refundPayment = (id: string, paise: number, notes: Record<string, string>) =>
  rz<{ id: string; amount: number }>(`/payments/${encodeURIComponent(id)}/refund`, { method: "POST", body: JSON.stringify({ amount: paise, notes }) });
