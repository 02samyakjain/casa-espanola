import { test } from "node:test";
import assert from "node:assert/strict";
import { phoneKey, toE164, digits } from "../../lib/phone";
import { WA_TEMPLATES, waParam } from "../../lib/whatsapp/templates";
import { renderEmail, esc } from "../../lib/email/render";
import { describe } from "../../lib/notification-text";

test("phone matching ignores formatting and country code", () => {
  for (const p of ["+91 98765 43210", "098765-43210", "9876543210", "(+91) 98765-43210", "0091 9876543210"]) assert.equal(phoneKey(p), "9876543210");
  assert.notEqual(phoneKey("9876543211"), phoneKey("9876543210"));
});
test("E.164 normalisation", () => {
  assert.equal(toE164("98765 43210", "91"), "919876543210"); assert.equal(toE164("+91 98765 43210"), "919876543210"); assert.equal(toE164("09876543210", "91"), "919876543210");
  assert.equal(toE164("+1 415 555 2671"), "14155552671"); assert.equal(toE164("12345"), null); assert.equal(toE164(""), null); assert.equal(toE164("abc"), null); assert.equal(digits("a1b2"), "12");
});
test("WhatsApp params are clean and never empty", () => {
  assert.equal(waParam("a\n\n  b\t c"), "a b c"); assert.equal(waParam(""), "-"); assert.equal(waParam(null), "-"); assert.equal(waParam("x".repeat(500)).length, 200);
});
test("every WhatsApp template yields the right number of non-empty params", () => {
  const sample: Record<string, any> = { title: "HW 1", due_at: "2027-01-10T10:00:00Z", batch: "A1 Evening", starts_at: "2027-01-10T12:30:00Z", where: "Room 2", outstanding: 4000, due_date: "2027-01-10", amount: 1500, level: "A1", name: "Ana", course: "A1", source: "website" };
  const want: Record<string, number> = { homework_new: 2, homework_deadline: 2, class_reminder: 3, fee_reminder: 2, payment_success: 1, announcement: 1, exam_results: 1, certificate_issued: 1, demo_confirmed: 3, new_enquiry: 3 };
  for (const [k, n] of Object.entries(want)) { const ps = WA_TEMPLATES[k].params(sample); assert.equal(ps.length, n, k); ps.forEach((x) => assert.ok(x.trim().length > 0 && !/[\n\t]/.test(x), k)); assert.match(WA_TEMPLATES[k].name, /^ce_[a-z_]+$/); }
  assert.deepEqual(Object.keys(WA_TEMPLATES).sort(), Object.keys(want).sort());
});
test("email rendering escapes everything and blocks header injection", () => {
  const r = renderEmail({ title: "Hi\r\nBcc: evil@x.com", body: "<script>alert(1)</script> & more", href: "/student/fees", siteUrl: "https://casa.example/", academy: "Casa <b>" });
  assert.ok(!r.subject.includes("\n") && !r.subject.includes("\r")); assert.ok(!r.html.includes("<script>")); assert.ok(r.html.includes("&lt;script&gt;")); assert.ok(r.html.includes("https://casa.example/student/fees")); assert.ok(r.html.includes("Casa &lt;b&gt;"));
  assert.equal(esc(`"'<>&`), "&quot;&#39;&lt;&gt;&amp;");
});
test("describe covers every template that can be queued", () => {
  for (const t of ["homework_new", "homework_deadline", "class_reminder", "fee_reminder", "payment_success", "announcement", "exam_results", "certificate_issued", "demo_confirmed", "new_enquiry", "lead_followup"]) assert.notEqual(describe(t, { title: "x" }).title, "Notification", t);
});
import { nextStep, MAX_ATTEMPTS } from "../../lib/retry";
test("retry policy: backoff grows, permanent errors and the 5th failure stop", () => {
  assert.deepEqual(nextStep(1, false), { action: "retry", delayMin: 1 }); assert.deepEqual(nextStep(2, false), { action: "retry", delayMin: 5 });
  assert.deepEqual(nextStep(3, false), { action: "retry", delayMin: 15 }); assert.deepEqual(nextStep(4, false), { action: "retry", delayMin: 60 });
  assert.deepEqual(nextStep(MAX_ATTEMPTS, false), { action: "fail" }); assert.deepEqual(nextStep(1, true), { action: "fail" });
  let attempt = 0, sends = 0; for (;;) { attempt++; sends++; if (nextStep(attempt, false).action === "fail") break; } assert.equal(sends, MAX_ATTEMPTS);   // exactly 5 tries, never infinite
});
import { csvCell, toCsv } from "../../lib/csv";
import { isSameOrigin } from "../../lib/csrf";
test("CSV neutralises spreadsheet formulas and quotes", () => {
  for (const evil of ["=HYPERLINK(\"http://x\")", "+1+1", "-2+3", "@SUM(A1)", "\t=cmd", "\r=cmd"]) assert.ok(csvCell(evil).startsWith(`"'`), evil);
  assert.equal(csvCell('say "hi"'), '"say ""hi"""'); assert.equal(csvCell(null), '""'); assert.equal(toCsv([["a", "b"], [1, "=x"]]), '"a","b"\r\n"1","\'=x"');
});
test("same-origin check blocks cross-site POSTs", () => {
  const site = "https://casa.example";
  assert.equal(isSameOrigin({ origin: "https://casa.example", host: "casa.example", siteUrl: site }), true);
  assert.equal(isSameOrigin({ origin: "https://evil.example", host: "casa.example", siteUrl: site }), false);
  assert.equal(isSameOrigin({ origin: "https://casa.example.evil.com", host: "casa.example", siteUrl: site }), false);
  assert.equal(isSameOrigin({ origin: "null", host: "casa.example", siteUrl: site }), false);
  assert.equal(isSameOrigin({ origin: null, secFetchSite: "cross-site", host: "casa.example", siteUrl: site }), false);
  assert.equal(isSameOrigin({ origin: null, secFetchSite: "same-origin", host: "casa.example", siteUrl: site }), true);
  assert.equal(isSameOrigin({ origin: null, host: "casa.example", siteUrl: site }), true);     // curl / server-to-server
  assert.equal(isSameOrigin({ origin: "https://casa.example", secFetchSite: "cross-site", host: "casa.example", siteUrl: site }), false);
});
