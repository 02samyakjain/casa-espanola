# Architecture
Browser → Next.js (Server Components / Server Actions / Route Handlers) → Supabase.
- **User-scoped client** (`lib/supabase/server.ts`): runs as the logged-in user; RLS enforces access.
- **Service-role client** (`lib/supabase/admin.ts`, `server-only`): webhooks, grading, role assignment, lead intake, admin aggregates after `requireRole('admin')`.
- **Layers:** `app/` routes → `services/` data access → `lib/` integrations (payments, whatsapp, email, permissions).
- **Storage buckets (private):** `materials`, `submissions`, `speaking`, `reference`, `certificates`; access through short-lived signed URLs generated server-side after a permission check.
- **Notifications:** rows in `notifications` act as an outbox; a cron route sends via WhatsApp/Resend with retry (`attempts`, `next_attempt_at`) and in-app fallback; sends require `notification_preferences` consent.
- **Payments:** create order (server) → Razorpay checkout → verify signature (server) + webhook (idempotent via `webhook_events`) → payment `verified` → trigger recomputes invoice → receipt row.

## Stage 6-8 additions
- **Authorisation in depth:** (1) middleware blocks anonymous users; (2) each dashboard layout and **every page and route re-checks the role** (layouts are skipped on soft navigation); (3) server actions check the caller; (4) Postgres RLS + column privileges + triggers enforce the rules for anyone calling the API directly. `test:security` fails the build if a new action, route or page skips step 2-3.
- **Messaging:** every event goes through `notify()` into the `notifications` outbox; `dispatchPending()` sends WhatsApp (approved templates only) and email with leases, dedupe keys, backoff, fallback and delivery receipts; consent is checked at queue time and again at send time.
- **Exams:** server-held answer keys, server-enforced deadlines, atomic submission, results gated by `results_release_at`; students never read questions or attempts straight from the database.
- **Analytics:** admin-only SQL functions called with the admin's own session (they refuse anyone else); server-rendered SVG charts; CSV exports are formula-safe.
- **Performance:** RLS uses set-membership helpers evaluated once per query; public pages are cacheable (ISR) via a cookie-free client; see `docs/PERFORMANCE.md`.
- **Operations:** `/api/health`, daily crons with idempotent jobs, `scripts/check-bundle-secrets.sh`, CI workflow, `docs/DEPLOYMENT.md`.
