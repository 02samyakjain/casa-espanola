# Deployment guide

Do this on a **staging** copy first (separate Supabase project + Vercel preview + Razorpay *test* keys), then repeat for production.

## 0. Accounts you need
Supabase · Vercel · GitHub · Razorpay (KYC takes days: start early) · Meta Business + WhatsApp Cloud API · Resend · a domain name.

## 1. Supabase
1. Create a project. Pick the region closest to your users (Mumbai `ap-south-1` for India). Note the project URL, `anon` key and `service_role` key.
2. Apply the migrations **in order** (`supabase/migrations/…0001` to `…0010`): `supabase link --project-ref <ref>` then `supabase db push`, or paste each file into the SQL editor. Take a backup first if the project already holds data. Migrations are forward-only.
3. Verify: Storage shows five **private** buckets (`materials`, `reference`, `submissions`, `speaking`, `certificates`). Do not add storage policies; the app uses signed URLs only.
4. Authentication → Settings:
   - Site URL = your domain. Redirect URLs: `https://YOUR-DOMAIN/auth/callback`.
   - Enable **email confirmations**.
   - Set minimum password length ≥ 8 and, on paid plans, enable leaked-password protection.
   - Use **custom SMTP** (Resend) for auth emails; Supabase's built-in sender is heavily rate limited.
   - Recommended: enable TOTP MFA and require it for admin accounts (the UI for enrolment is not built; see SECURITY.md).
5. Create your first admin: sign up at `/register`, confirm the email, then run
   `insert into user_roles (user_id, role) select id, 'admin' from profiles where email = 'you@example.com';`
   (then create a **second** admin: payments recorded by one admin must be verified by another).
6. Optional demo content: run `supabase/seed.sql` (courses flagged `is_sample`). Never run `npm run seed:demo` against production.
7. Backups: on a paid plan enable daily backups and point-in-time recovery (payments and grades are not re-creatable). Do a test restore once.

## 2. Vercel
1. Import the GitHub repo. Framework preset: Next.js.
2. `vercel.json` pins functions to `bom1` (Mumbai). **Change it to match your Supabase region** to avoid cross-region latency on every query.
3. Environment variables (Production *and* Preview; see `.env.example` for the full annotated list). Server-only secrets must never start with `NEXT_PUBLIC_`:

| Variable | Notes |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://YOUR-DOMAIN` (used in emails, QR codes, redirects, CSRF check) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | from Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | server only. Anyone holding it bypasses all security |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | start with *test* keys |
| `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | see step 4 |
| `RESEND_API_KEY`, `EMAIL_FROM` | domain must be verified in Resend |
| `CRON_SECRET` | long random string; Vercel sends it as a bearer token to the cron routes |
| `ACADEMY_NAME`, `ACADEMY_ADDRESS`, `ACADEMY_PHONE`, `ACADEMY_EMAIL`, `CERT_SIGNATORY_NAME`, `CERT_SIGNATORY_TITLE` | printed on receipts and certificates |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | digits only; shows the floating WhatsApp button |
| `DEFAULT_COUNTRY_CODE` | default `91` |
| `CSP_ENFORCE` | leave `false` until step 6 |

4. Put your signature image at `public/signature.png` (optional) and redeploy.
5. Add your domain, wait for HTTPS. HSTS is already sent by the app.
6. **Cron:** the included schedules run once a day (works on Hobby). On Pro you can run `/api/cron/reminders` hourly and `/api/cron/notifications` every 5 minutes; both are idempotent.

## 3. Razorpay
1. Test mode first. Dashboard → Webhooks → add `https://YOUR-DOMAIN/api/webhooks/razorpay` with your secret (`RAZORPAY_WEBHOOK_SECRET`) and events `payment.captured`, `order.paid`, `payment.failed`, `refund.created`, `refund.processed`.
2. Run the payment tests in `docs/TESTING.md` (success, failure, closed-window-then-webhook, refund).
3. Only then switch to live keys and re-create the webhook with the live secret.

## 4. WhatsApp Cloud API
Follow `docs/WHATSAPP_TEMPLATES.md`: submit the 10 templates (approval can take a day or more), add the webhook `https://YOUR-DOMAIN/api/webhooks/whatsapp` (verify token = `WHATSAPP_VERIFY_TOKEN`, subscribe to *messages*), use a permanent system-user token. Until credentials exist, messages stay queued (see Admin → Message outbox); nothing is faked.

## 5. Resend
Verify your sending domain (SPF, DKIM, DMARC). Use a `no-reply@` address on that domain for `EMAIL_FROM`.

## 6. Turn on the Content-Security-Policy (do not skip)
The policy ships in **report-only** mode because it must be checked in real browsers. On staging: open each role's dashboard, take an exam, record speaking audio, pay with Razorpay test mode, open a certificate; check the browser console and your host logs for `CSP violation`. Fix or allow-list anything legitimate, then set `CSP_ENFORCE=true`.

## 7. Go-live smoke test (15 minutes)
- `https://YOUR-DOMAIN/api/health` returns `{"status":"ok"}`.
- Admin → Settings shows every item ✔ except those you deliberately skipped.
- Register a test student, verify email, log in. Admin creates a batch and enrols them.
- Upload a PDF material, publish, open it as the student; try the download of a view-only file (must be refused).
- Student pays ₹1 in Razorpay test mode; receipt PDF downloads; admin sees the invoice update.
- Record a manual payment as admin A; confirm admin A **cannot** verify it, admin B can.
- Submit an enquiry on `/contact` (appears in Admin → Leads; admins get a notification).
- Visit `/verify/BADNUMBER` (shows "not valid", no crash).
- Run Admin → Message outbox → "Send queued messages now" and confirm statuses.

## 8. Before real students sign up (operational policies)
Privacy policy and terms (you hold minors' data and phone numbers; get legal advice on consent, including parental consent for under-18s under applicable law, e.g. India's DPDP Act), refund policy, WhatsApp consent wording (the app shows it; confirm it matches your policy), data retention period, who may verify payments, what to do when staff leave (deactivate in Admin → Teachers/Parents), and who monitors the outbox and failed webhooks.

## 9. Monitoring and operations
- Uptime monitor on `/api/health` (503 means the database is unreachable).
- Vercel log search for: `webhook_error`, `CSP violation`, `Analytics unavailable`.
- Weekly: Admin → Message outbox → Failed; Admin → Fees → Manual payments awaiting verification.
- Rotate the service-role key, Razorpay and WhatsApp secrets if anyone with access leaves; redeploy after changing env vars.
- Rollback: Vercel → Deployments → promote a previous deployment (instant). Database migrations are forward-only; restore from backup if a migration must be undone.
