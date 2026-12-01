export const digits = (s: unknown) => String(s ?? "").replace(/\D/g, "");
/** Matching key: last 10 digits. Mirrors leads.phone_normalized in the database. */
export const phoneKey = (s: unknown) => digits(s).slice(-10);
/** WhatsApp wants country code + number, digits only. 10-digit numbers get DEFAULT_COUNTRY_CODE (India by default). */
export function toE164(raw: unknown, cc = process.env.DEFAULT_COUNTRY_CODE ?? "91"): string | null {
  let d = digits(raw); if (!d) return null;
  if (d.startsWith("00")) d = d.slice(2); else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) d = cc + d;
  return d.length >= 11 && d.length <= 15 ? d : null;
}
