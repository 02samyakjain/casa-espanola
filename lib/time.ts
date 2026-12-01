// Academy runs on IST. <input type="datetime-local"> has no zone, so we pin it here (change if you operate elsewhere).
export const ACADEMY_TZ = "Asia/Kolkata";
const OFFSET = "+05:30";
export function fromLocalInput(v: string | undefined | null): string | null {
  if (!v) return null;
  const d = new Date(`${v.length === 16 ? v + ":00" : v}${OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
export const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: ACADEMY_TZ, dateStyle: "medium", timeStyle: "short" });
/** ISO instant -> value for <input type="datetime-local"> in academy time. */
export const toLocalInput = (iso: string) => new Date(iso).toLocaleString("sv-SE", { timeZone: ACADEMY_TZ }).slice(0, 16).replace(" ", "T");
