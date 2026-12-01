export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
/** Branded, injection-safe email. Subject has CR/LF stripped (header injection); every dynamic value is HTML-escaped. */
export function renderEmail(o: { title: string; body: string; href?: string; siteUrl: string; academy: string }) {
  const link = o.href ? (o.href.startsWith("/") ? o.siteUrl.replace(/\/$/, "") + o.href : o.href) : null;
  const subject = o.title.replace(/[\r\n]+/g, " ").trim().slice(0, 150);
  const html = `<!doctype html><html><body style="margin:0;background:#F5F0E7;font-family:Arial,sans-serif;color:#1e293b"><div style="max-width:560px;margin:0 auto;padding:24px"><div style="background:#102B57;color:#fff;padding:16px 20px;border-radius:10px 10px 0 0;font-size:18px;font-weight:bold">${esc(o.academy)}</div><div style="background:#fff;padding:24px 20px;border-radius:0 0 10px 10px"><h2 style="margin:0 0 12px;color:#102B57;font-size:20px">${esc(o.title)}</h2><p style="margin:0 0 18px;line-height:1.5;white-space:pre-line">${esc(o.body)}</p>${link ? `<a href="${esc(link)}" style="display:inline-block;background:#D84A4A;color:#fff;text-decoration:none;padding:10px 18px;border-radius:6px">Open</a>` : ""}</div><p style="font-size:11px;color:#64748b;text-align:center;margin-top:14px">You receive this because of your notification settings. You can change them in your account.</p></div></body></html>`;
  return { subject, html, text: `${o.title}\n\n${o.body}${link ? `\n\n${link}` : ""}` };
}
