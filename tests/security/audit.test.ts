// Static security audit. Fails the build if new code skips an authorisation check, leaks a secret to the browser, or adds an undocumented env var.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative, dirname } from "node:path";

const ROOT = process.cwd();
const walk = (dir: string, out: string[] = []): string[] => { if (!existsSync(dir)) return out; for (const n of readdirSync(dir)) { if (n === "node_modules" || n === ".next" || n.startsWith(".git")) continue; const p = join(dir, n); statSync(p).isDirectory() ? walk(p, out) : out.push(p); } return out; };
const rel = (p: string) => relative(ROOT, p).split("\\").join("/");
const src = [...walk(join(ROOT, "app")), ...walk(join(ROOT, "lib")), ...walk(join(ROOT, "components")), ...walk(join(ROOT, "services")), join(ROOT, "middleware.ts")].filter((f) => /\.(ts|tsx)$/.test(f) && existsSync(f));
const read = (f: string) => readFileSync(f, "utf8");
const GUARD = /requireRole\(|getSession\(|auth\.getUser\(/;

test("every server action checks who is calling (or is explicitly allow-listed with a reason)", () => {
  const ALLOW: Record<string, string> = {
    "app/(auth)/actions.ts::signIn": "login itself", "app/(auth)/actions.ts::register": "public sign-up (rate limited)", "app/(auth)/actions.ts::requestPasswordReset": "public (rate limited, no account enumeration)", "app/(auth)/actions.ts::signOut": "ends the caller's own session",
    "lib/actions-notifications.ts::markAllRead": "RLS-scoped client: can only touch the caller's own rows",
  };
  const bad: string[] = [];
  for (const f of src) { const t = read(f); if (!/^\s*["']use server["']/.test(t)) continue;
    const m = [...t.matchAll(/export async function (\w+)\(/g)];
    m.forEach((x, i) => { const body = t.slice(x.index!, m[i + 1]?.index ?? t.length); const key = `${rel(f)}::${x[1]}`; if (!GUARD.test(body.slice(0, 700)) && !ALLOW[key]) bad.push(key); });
    assert.ok(!/^export (const|let|var|function)\b/m.test(t), `${rel(f)} exports a non-async value from a "use server" file (Next.js forbids it)`);
  }
  assert.deepEqual(bad, [], `Server actions without an auth guard near the top:\n${bad.join("\n")}`);
});

test("every API route authenticates, verifies a signature, or is deliberately public", () => {
  const PUBLIC: Record<string, string> = { "app/api/leads/route.ts": "public enquiry form: validated, rate limited, same-origin, honeypot", "app/api/csp-report/route.ts": "browser CSP reports (rate limited)", "app/api/health/route.ts": "uptime probe, exposes only ok/degraded" };
  const bad: string[] = [];
  for (const f of src.filter((f) => /app\/api\/.*route\.ts$/.test(rel(f)))) { const t = read(f), k = rel(f);
    if (!(GUARD.test(t) || /CRON_SECRET|verifyWebhookSignature\(/.test(t) || PUBLIC[k])) bad.push(k);
    if (/export async function (POST|PUT|PATCH|DELETE)/.test(t) && /getSession\(/.test(t) && !/requestIsSameOrigin\(/.test(t)) bad.push(`${k} (cookie-authenticated mutation without a CSRF origin check)`);
  }
  assert.deepEqual(bad, [], `Unprotected routes:\n${bad.join("\n")}`);
});

test("role dashboards: layouts guard, and EVERY page/route re-checks the role itself (layouts are skipped on soft navigation)", () => {
  const roles = ["admin", "teacher", "student", "parent"]; const bad: string[] = [];
  for (const r of roles) { const l = join(ROOT, "app", r, "layout.tsx"); if (!existsSync(l) || !new RegExp(`requireRole\\(\\s*["']${r}["']`).test(read(l))) bad.push(`app/${r}/layout.tsx lacks requireRole("${r}")`); }
  for (const f of src) { const k = rel(f); const m = k.match(/^app\/(admin|teacher|student|parent)\/.*\/?(page\.tsx|route\.ts)$/); if (!m) continue;
    if (!new RegExp(`requireRole\\([^)]*["']${m[1]}["']`).test(read(f))) bad.push(`${k} does not call requireRole("${m[1]}")`); }
  assert.deepEqual(bad, [], `Pages relying only on their layout for authorisation:\n${bad.join("\n")}`);
});

test("service-role client is only used where access was checked", () => {
  const OK_PUBLIC = ["app/api/leads/route.ts", "app/api/health/route.ts", "app/(auth)/actions.ts"]; const bad: string[] = [];
  for (const f of src) { const k = rel(f), t = read(f); if (!/lib\/supabase\/admin["']/.test(t) || k.startsWith("lib/")) continue;
    if (k.startsWith("components/")) { if (!/\bSess\b/.test(t)) bad.push(`${k} (component using the admin client must take a verified Sess)`); continue; }
    if (k.startsWith("services/")) continue;   // callers are checked above
    if (!(GUARD.test(t) || /CRON_SECRET|verifyWebhookSignature\(/.test(t) || OK_PUBLIC.includes(k) || /^app\/(admin|teacher|student|parent)\//.test(k))) bad.push(k);
  }
  assert.deepEqual(bad, [], `Admin-client use without an authorisation check:\n${bad.join("\n")}`);
});

test("browser code never imports server-only modules or reads secret env vars", () => {
  const serverOnly = new Set(src.filter((f) => /import\s+["']server-only["']/.test(read(f))).map(rel)); const bad: string[] = [];
  const resolve = (from: string, spec: string) => { const base = spec.startsWith("@/") ? spec.slice(2) : rel(join(dirname(join(ROOT, from)), spec)); return [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((c) => existsSync(join(ROOT, c))); };
  for (const f of src) { const t = read(f), k = rel(f); if (!/^\s*["']use client["']/.test(t)) continue;
    for (const m of t.matchAll(/from\s+["']([^"']+)["']/g)) { const r = m[1].startsWith("@/") || m[1].startsWith(".") ? resolve(k, m[1]) : null; if (r && serverOnly.has(r)) bad.push(`${k} imports server-only ${r}`); }
    for (const m of t.matchAll(/process\.env\.(\w+)/g)) if (!m[1].startsWith("NEXT_PUBLIC_") && m[1] !== "NODE_ENV") bad.push(`${k} reads secret env ${m[1]}`); }
  assert.deepEqual(bad, [], bad.join("\n"));
});

test("no secret is ever exposed through a NEXT_PUBLIC_ name", () => {
  const files = [...src, join(ROOT, ".env.example")]; const bad: string[] = [];
  for (const f of files) for (const m of read(f).matchAll(/NEXT_PUBLIC_[A-Z0-9_]+/g)) if (/SECRET|SERVICE|TOKEN|PRIVATE|PASSWORD|WEBHOOK/.test(m[0])) bad.push(`${rel(f)}: ${m[0]}`);
  assert.deepEqual(bad, []);
});

test("every environment variable used in code is documented in .env.example", () => {
  const doc = read(join(ROOT, ".env.example")); const used = new Set<string>(); const IGNORE = new Set(["NODE_ENV", "NEXT_RUNTIME", "CI", "NEXT_PHASE"]);
  for (const f of src) for (const m of read(f).matchAll(/process\.env\.([A-Z0-9_]+)/g)) if (!IGNORE.has(m[1])) used.add(m[1]);
  const missing = [...used].filter((v) => !new RegExp(`^#?\\s*${v}=`, "m").test(doc)); assert.deepEqual(missing, [], `Add to .env.example: ${missing.join(", ")}`);
});

test("no dangerous sinks: dangerouslySetInnerHTML, eval, new Function", () => {
  const bad: string[] = []; for (const f of src) { const t = read(f); if (/dangerouslySetInnerHTML|\beval\(|new Function\(/.test(t)) bad.push(rel(f)); }
  assert.deepEqual(bad, []);
});
