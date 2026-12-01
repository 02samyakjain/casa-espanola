import { createHmac, timingSafeEqual } from "node:crypto";
export const hmacHex = (secret: string, payload: string) => createHmac("sha256", secret).update(payload).digest("hex");
export function safeEqualHex(a: string, b: string): boolean {
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b) || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}
/** Checkout callback: HMAC_SHA256(order_id + "|" + payment_id, KEY_SECRET) */
export const verifyCheckoutSignature = (orderId: string, paymentId: string, sig: string, secret: string) =>
  !!sig && safeEqualHex(hmacHex(secret, `${orderId}|${paymentId}`), sig);
/** Webhook: HMAC_SHA256(raw request body, WEBHOOK_SECRET) */
export const verifyWebhookSignature = (rawBody: string, sig: string | null, secret: string) =>
  !!sig && safeEqualHex(hmacHex(secret, rawBody), sig);
