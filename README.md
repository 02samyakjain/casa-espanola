# Casa Española — Academy Management System

Next.js 15 (App Router, TypeScript) · Tailwind · Supabase (Postgres, Auth, Storage) · Razorpay · WhatsApp Cloud API · Resend · Vercel

## Status (honest)
| Stage | Scope | State |
|---|---|---|
| 1 | Setup, branding, public site, auth, DB foundation | **Built** |
| 2 | Role dashboards + permissions | **Built** (server-side `requireRole` + RLS) |
| 3 | Course / batch / student / teacher / material management | **Built** (admin CRUD, enrolment with capacity check, CSV export, deactivation with auth ban, direct-to-storage uploads, signed URLs) |
| 4 | Homework, grading, attendance | **Built** (create → submit → grade/return → feedback; sessions, recurring schedule, attendance sheet, % and monthly report, parent view) |
| 5 | Fees, Razorpay, manual payments, receipts | **Built** (see Stage 5 notes). Needs your Razorpay keys to go live |
| 6 | Quizzes, speaking, certificates | **Built** (see Stage 6 notes) |
| 7 | CRM pipeline UI, WhatsApp, email | **Built** (see Stage 7 notes). WhatsApp/email need your credentials |
| 8 | Analytics, security & performance testing, deployment | **Built** (see Stage 8 notes). Browser/device testing and live-integration testing are yours to do: `docs/TESTING.md` |

Nothing in the UI is hardcoded: every dashboard number is a database query.

## Setup
1. `npm install`
2. Create a Supabase project. Run `supabase/migrations/*.sql` in order (SQL editor or `supabase db push`). Optionally run `supabase/seed.sql` (rows flagged `is_sample`).
3. `cp .env.example .env.local` and fill values. **Server-only secrets must never be prefixed `NEXT_PUBLIC_`.**
4. Supabase → Auth: enable email confirmation; set Site URL and redirect URLs.
5. Sign up through `/register`, then promote yourself:
   `insert into user_roles (user_id, role) select id,'admin' from profiles where email='you@example.com';`
6. `npm run dev`

## Security model
- Roles live in `user_roles`, assigned **server-side only** (clients cannot write it).
- Every protected layout calls `requireRole()`; middleware only blocks anonymous access.
- RLS is enabled on every table; admin-all policy + least-privilege policies per role (see `20260101000004_rls.sql`).
- Quiz answer keys are in `question_answer_keys` with **no student policy**; grading runs server-side.
- Payments: clients have no INSERT/UPDATE on `payments`; invoices recompute only from `state='verified'` rows (trigger). Razorpay verification happens server-side (Stage 5).
- Service-role client is `server-only` and used for webhooks, grading, role assignment, public lead intake.

## Testing
`npm run typecheck` · `next build` (passes) · DB/RLS: `PGHOST=… PGPORT=… npm run test:db` (needs a scratch Postgres; runs migrations + 139 database checks + 40 unit tests + 8 static security audits, rolled back).

## Configuration needed from you
Supabase keys · Razorpay key id/secret/webhook secret · WhatsApp phone-number id, token and **approved templates** · Resend key + verified domain · `CRON_SECRET` for reminder jobs.

## Deploy
Push to GitHub → import in Vercel → add env vars → set Razorpay webhook to `/api/webhooks/razorpay`.

## Stage 2-4 notes
- **Uploads:** browser asks the server for a one-time signed upload URL (`requestUpload`, role-checked), uploads straight to a private bucket, then the server verifies the object exists under the user's own folder before saving a row. Bucket-level size/MIME limits are enforced by Supabase (migration 5), so files over Vercel's 4.5 MB body limit work.
- **Downloads/preview:** `/api/files/{material|submission|reference}/{id}` reads the row with the caller's RLS-scoped client, then mints a 60-second signed URL. `allow_download=false` gives students preview only.
- **Teachers** can only manage their own batches (`canManageBatch`, checked server-side on every write) and need the `can_upload_materials` / `can_grade` flags.
- **Late homework** is detected on the server from the deadline (never from the client). Times are entered in IST (`lib/time.ts`).
- **Attendance %** counts present + late as attended.
- New users are created by admins with a temporary password. A self-service "forgot password" page is not built yet (use Supabase's reset email or add it in Stage 8).
- Gaps from the first Stage 2-4 pass are now filled: parent accounts + child linking UI, forgot/reset/change password (with `/auth/callback`), edit/delete for homework and classes (blocked once submissions/attendance exist), pagination (25/page) on students, leads and fees, in-app notifications page with unread badge, teachers can preview admin-uploaded materials for their batches.

## Stage 5: fees & payments
**Flow (online):** student clicks Pay → `POST /api/payments/create-order` creates a `payments` row (`created`) + Razorpay order (amount capped at the invoice balance) → Checkout → browser calls `POST /api/payments/verify` → server checks the HMAC signature, then **asks Razorpay's API** for status/amount/order, captures if only authorised, and flips the payment to `verified` with a compare-and-set. `POST /api/webhooks/razorpay` does the same independently (signature over the raw body, `webhook_events` idempotency, handles captured / failed / refund events). The browser's word is never enough, and the webhook finalises payments the browser never reported.
**Manual payments:** admin records cash/UPI/bank (reference required for UPI/bank, duplicate references rejected, cannot exceed the balance incl. pending). It stays `pending_verification` and does **not** reduce the balance until a *different* admin verifies it (a switch in Admin → Settings relaxes this for one-admin academies; the database enforces it too).
**Invoices:** created by admin with N installments (whole-paisa split, last absorbs rounding). Status is derived in the database from *verified* payments and installment due dates (IST): paid / overdue / partially paid / pending.
**Receipts:** created on verification; PDF at `/api/receipts/{id}/pdf` (students, their parents and admins via RLS). Refunds are full refunds only (Razorpay API for online; recorded for cash/transfer) and revert the invoice balance.
**Reminders:** `vercel.json` runs `/api/cron/reminders` daily (needs `CRON_SECRET`): refreshes overdue statuses, then queues in-app reminders 3 days before, on the due date, and weekly while overdue.
**Razorpay setup:** set `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`; in the Razorpay dashboard add a webhook to `https://YOUR-DOMAIN/api/webhooks/razorpay` for `payment.captured`, `order.paid`, `payment.failed`, `refund.created`, `refund.processed`. Without keys, online payment is simply disabled (never simulated).
**Decisions to review:** only students start online payments (parents are read-only per your spec); partial refunds not supported; WhatsApp/email reminders arrive in Stage 7 (the outbox rows already exist).

## Stage 6: exams, speaking, certificates
**Exams.** Staff build exams with 8 question types (MCQ, true/false, fill-in-the-blank, match, sentence arrangement, translation, short answer, audio comprehension). Objective types are auto-graded on the server; short answers and translations that are not on the accepted list go to manual marking. Match gives partial credit; accents are significant when grading Spanish. Answer keys live in `question_answer_keys`, which no student or parent policy can read. Students never read questions from the database: a question paper is served only during their own timed attempt, in a per-attempt random order. The deadline is computed on the server (the browser clock is cosmetic), answers autosave every 15 s, the attempt auto-submits at zero, and a daily cron grades attempts abandoned mid-exam. One attempt per student; questions lock once anyone has started. Scores and answers are hidden from students *and parents* by RLS until `results_release_at` has passed (release immediately, at a set time, or manually); correct answers are only revealed on the results page after release.
**Speaking.** Students record in the browser (MediaRecorder; Safari uses m4a) or upload a file, straight to the private `speaking` bucket. Teachers listen via short-lived signed URLs and score pronunciation, fluency, vocabulary and grammar (0-10) with comments, or request a resubmission, which unlocks exactly one more attempt.
**Certificates.** Flow: admin marks completion for the batch/student, prepares the certificate, then approves it. Approval generates the branded A4 PDF (with QR code), stores it privately, notifies the student and makes it verifiable. Admin can revoke with a reason. Public page `/verify/{number}` shows name, level, date and validity; numbers carry a random suffix so they cannot be enumerated, and lookups are rate limited. Put your signature image at `public/signature.png` and set `CERT_SIGNATORY_NAME` / `CERT_SIGNATORY_TITLE`.
**Known limits.** PDFs use standard fonts, so characters outside Western European alphabets print as `?` (embed a Unicode font with `@pdf-lib/fontkit` for Hindi names). Exam questions cannot be edited after students start (by design). No question bank/import yet. No anti-cheating beyond timing, one attempt and randomised order.

## Stage 7: CRM, demo bookings, WhatsApp & email
**CRM (admin).** `/admin/leads`: search (name/phone/email), filters (stage, source, assignee, follow-up due/overdue), stage counts, pagination. Lead page: edit details, move stage (lost requires a reason; `converted` only via Convert), assign to staff, set follow-up date, log calls/WhatsApp/emails/visits, full activity history, and **Convert to student** (creates the login, student ID, optional batch enrolment, keeps history). Leads arrive from the website form, WhatsApp inbound messages, and manual entry. **Duplicates:** an open lead cannot share a phone number with another (matched on the last 10 digits, so +91 / 0 / spaces / dashes do not matter); the database enforces it. Manual entry also refuses numbers already registered to a user.
**Demo bookings.** `/admin/demos`: confirm (with optional https meeting link, which notifies the lead by email/WhatsApp if they consented), complete, no-show, cancel. Lead stage follows automatically.
**Messaging engine.** Every event goes through `notify()`: an in-app notification always, plus email and/or WhatsApp rows only for people who opted in. Linked parents also receive fee, payment, exam, certificate and homework-deadline events. Rows form an outbox processed by `dispatchPending()` right after queueing and by the cron sweep. Safeguards: consent re-checked at send time; WhatsApp only via approved templates (`docs/WHATSAPP_TEMPLATES.md`); lease so two workers never double-send; dedupe keys so reminders never repeat; 5 attempts with 1/5/15/60/180-minute backoff; permanent errors (bad number, template rejected) fail immediately; a failed WhatsApp falls back to email; statuses move forward only (sent → delivered → read). Channels without credentials stay queued and are *never* shown as sent. `/admin/outbox` shows status, errors and Retry.
**Consent.** Users opt in at *Notification settings* (records a timestamp; admins cannot opt anyone in). Replying STOP on WhatsApp withdraws consent. Website leads tick an explicit WhatsApp box; a lead who messages you first may be replied to.
**Webhook** `/api/webhooks/whatsapp`: verified with `X-Hub-Signature-256`; handles delivery receipts, STOP, and inbound messages (unknown numbers become leads; message text is not stored in the event log).
**Announcements.** Admin posts to roles and/or batches (students + parents + teacher of each batch); visible at `/announcements` through RLS; fan-out via the messaging engine.
**Scheduled jobs** (`vercel.json`, need `CRON_SECRET`): daily fee reminders, homework due within 36 h (only students who have not submitted), classes in the next 24 h, lead follow-ups (one message per assignee per day), closing abandoned exams, and a send sweep. All idempotent, so you can run them hourly on a paid Vercel plan for tighter reminders. Vercel Hobby only allows daily crons.
**Settings page** lists what is configured and what is missing (values are never shown) and the webhook URLs to paste.
**Limits.** Staff = admins (no separate staff role yet). STOP matching scans profiles by last 10 digits (fine at academy scale). Messages to leads are limited to demo confirmations. Template language is a single setting.

## Stage 8: analytics, security, performance, deployment
**Analytics** (`/admin/analytics`): collections and new students/leads/conversions by month (SVG charts), collection rate, lead-source conversion, batch health (seats, attendance, homework completion, exam average, red flags), fee aging buckets, CSV export of each report. Computed by admin-only SQL functions that run under the admin's own session.
**Security review.** I attacked my own policies through the database API and *proved nine real weaknesses with failing queries before fixing them*: self-awarded homework marks, forged on-time status, a deactivated user re-activating themselves, an admin marking a Razorpay payment "verified" without gateway proof, overwriting an invoice balance or inserting a pre-verified payment (bypassing second-person verification), editing the audit log, dashboard pages that relied on their layout alone (Next.js skips layouts on soft navigation), the public teacher list showing no names, and attendance for students outside a batch. Fixes live in the database (migration `…0009`, `…0010`) and are pinned by tests. Details: `docs/SECURITY.md`.
**Hardening added:** least-privilege grants (anon limited to the public catalogue, no TRUNCATE, column-level update rights), payment/invoice/audit triggers, shared Postgres rate limiter, CSRF origin checks, strict nonce-based CSP (report-only until you verify it, see DEPLOYMENT step 6), HSTS and other headers, `/api/health`, loading skeletons and error/404 pages, dependency fixes (`npm audit`: 0 vulnerabilities).
**Performance.** Benchmarked at 2,000 students / 100k attendance rows. Row-level-security queries that took 2-7 *seconds* now take 3-35 ms (policies rewritten to set-based checks; 139 tests prove access rules unchanged). Public pages are statically cached. Details and method: `docs/PERFORMANCE.md`.
**Run everything:** `npm run test:all` (types, unit, security audit, database), `npm run check:secrets`, `npm run perf`. CI: `.github/workflows/ci.yml`.
**Docs:** `docs/DEPLOYMENT.md` (step-by-step go-live), `docs/TESTING.md` (automated + manual checklists), `docs/SECURITY.md`, `docs/PERFORMANCE.md`, `docs/ARCHITECTURE.md`, `docs/WHATSAPP_TEMPLATES.md`. Optional demo data: `npm run seed:demo` (clearly flagged sample records, removable with `seed:demo:clean`).
**Honest limits.** No real-browser or device testing was done (recording on iOS Safari, checkout UI, CSP behaviour, mobile layouts); the Razorpay, WhatsApp, Resend and Supabase Storage integrations were never run against the live services; and legal/operational policies (privacy, consent for minors, refunds) are yours to define.
