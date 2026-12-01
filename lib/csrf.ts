/** Pure so it can be unit tested. Browsers always send Origin on cross-site POSTs; reject when it is present and not ours. */
export function isSameOrigin(h: { origin?: string | null; secFetchSite?: string | null; host?: string | null; siteUrl?: string | null }): boolean {
  if (h.secFetchSite && !["same-origin", "same-site", "none"].includes(h.secFetchSite)) return false;
  if (!h.origin) return !h.secFetchSite || h.secFetchSite !== "cross-site";       // non-browser clients send no Origin; they cannot ride a victim's cookies
  let o: URL; try { o = new URL(h.origin); } catch { return false; }
  const allowed = new Set<string>(); if (h.host) allowed.add(h.host.toLowerCase());
  if (h.siteUrl) { try { allowed.add(new URL(h.siteUrl).host.toLowerCase()); } catch { /* ignore */ } }
  return allowed.has(o.host.toLowerCase());
}
export const requestIsSameOrigin = (req: Request) => isSameOrigin({ origin: req.headers.get("origin"), secFetchSite: req.headers.get("sec-fetch-site"), host: req.headers.get("host"), siteUrl: process.env.NEXT_PUBLIC_SITE_URL });
