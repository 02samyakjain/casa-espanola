// Pins the Zod behaviours our forms and server actions rely on (guards the zod 3 -> 4 upgrade and future ones).
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { z } from "zod";

test("uuid: accepts v4 ids from Postgres/Node, rejects junk and injection attempts", () => {
  const u = z.string().uuid(); assert.ok(u.safeParse(randomUUID()).success); assert.ok(u.safeParse("3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b").success);
  for (const bad of ["", "not-a-uuid", "1' or '1'='1", "3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b'--", "../../etc/passwd"]) assert.equal(u.safeParse(bad).success, false, bad);
});
test("form coercion: numbers arrive as strings", () => {
  const n = z.coerce.number().int().min(1).max(24);
  assert.equal(n.parse("12"), 12); assert.equal(n.safeParse("0").success, false); assert.equal(n.safeParse("25").success, false); assert.equal(n.safeParse("abc").success, false); assert.equal(n.safeParse("1.5").success, false);
  assert.equal(z.coerce.number().positive().safeParse("0").success, false); assert.equal(z.coerce.number().min(0.5).parse("0.5"), 0.5);
});
test("optional-or-empty-string pattern used by every optional field", () => {
  const f = z.object({ email: z.string().trim().email().optional().or(z.literal("")), d: z.string().date().optional().or(z.literal("")) });
  assert.ok(f.safeParse({}).success); assert.ok(f.safeParse({ email: "", d: "" }).success); assert.ok(f.safeParse({ email: " a@b.co ", d: "2027-02-28" }).success);
  assert.equal(f.safeParse({ email: "nope" }).success, false); assert.equal(f.safeParse({ d: "2027-02-30" }).success, false); assert.equal(f.safeParse({ d: "28/02/2027" }).success, false);
});
test("strings: trim, length, regex, enum, https-only links", () => {
  assert.equal(z.string().trim().min(2).safeParse("  a ").success, false); assert.equal(z.string().trim().min(2).parse("  ab "), "ab");
  const phone = z.string().trim().regex(/^[+\d][\d\s\-()]{7,19}$/); assert.ok(phone.safeParse("+91 98765-43210").success); assert.equal(phone.safeParse("<script>").success, false); assert.equal(phone.safeParse("123").success, false);
  assert.equal(z.enum(["A1", "A2"]).safeParse("C9").success, false);
  const link = z.string().trim().url().startsWith("https://"); assert.ok(link.safeParse("https://meet.example/abc").success); assert.equal(link.safeParse("http://meet.example").success, false); assert.equal(link.safeParse("javascript:alert(1)").success, false);
});
test("extend/shape reuse (used by addStudent and convertLead)", () => {
  const base = z.object({ email: z.string().email(), password: z.string().min(10) }); const ext = base.extend({ name: z.string().min(2) });
  assert.ok(ext.safeParse({ email: "a@b.co", password: "x".repeat(10), name: "Ana" }).success); assert.equal(z.object({ e: base.shape.email }).safeParse({ e: "bad" }).success, false);
});
test("honeypot field must be empty", () => { const s = z.object({ website: z.string().max(0).optional() }); assert.ok(s.safeParse({ website: "" }).success); assert.equal(s.safeParse({ website: "http://spam" }).success, false); });
test("first issue is readable and path elements are stringifiable", () => {
  const r = z.object({ title: z.string().min(3) }).safeParse({ title: "a" }); assert.equal(r.success, false); if (!r.success) { assert.equal(String(r.error.issues[0].path[0]), "title"); assert.ok(r.error.issues[0].message.length > 0); }
});
