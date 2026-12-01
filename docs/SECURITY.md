# Security notes

## Model
Browsers talk to Next.js (server components, server actions, route handlers) and, with the user's own token, directly to Supabase's API. **Anyone logged in can call that API with their own token**, so the database must enforce the rules; application code alone is not enough. Server-only secrets (service-role key, Razorpay/WhatsApp/Resend secrets) never reach the browser.

## Controls (and the test that proves each)
| Control | Test |
|---|---|
| Row-level security on every table; students/parents/teachers see only their own scope | `test:db` (isolation checks); "RLS enabled on every table" |
| Roles only assigned server-side; deactivation blocks login (profile flag + auth ban) | `test:db`, code review |
| Authorisation re-checked in every server action, route handler and dashboard page | `test:security` (fails the build if one is missing) |
| Money: payment state machine, gateway payments verifiable only by the server, manual payments need a different verifier, verified payments immutable, invoice balance derived only from verified payments | `test:db` |
| Grades/punctuality cannot be forged through the API; users cannot change `is_active`, email, marks | `test:db` |
| Exam answer keys unreadable by students; questions/scores hidden until release | `test:db` |
| Audit log append-only | `test:db` |
| Webhooks: signature over the raw body, idempotency keys | `test:unit`, `test:db` |
| Private storage, signed URLs of 60 s, server-minted upload paths, bucket MIME/size limits | design + `test:db` (no storage policies) |
| Least privilege: anon limited to the public catalogue; no TRUNCATE; secret tables unreachable | `test:db` |
| Rate limiting shared across instances (Postgres) | `test:db` |
| CSRF origin check on cookie-authenticated POSTs; Next.js checks origin on server actions | `test:unit` |
| Security headers; nonce-based CSP (report-only until enabled) | manual (DEPLOYMENT step 6) |
| No secrets in browser bundles | `check:secrets` |
| Dependencies | `npm audit` in CI |

## Issues found in the Stage 8 review and fixed
Found by reading the policies as an attacker and **proving each with a failing query before fixing**:
1. A student could insert homework with marks they chose (RLS allowed any column). 2. A student could fake on-time submission of overdue work. 3. A deactivated user could re-activate their own profile. 4. An admin could mark a Razorpay payment "verified" through the API with no gateway proof. 5. An admin could overwrite an invoice balance directly. 6. An admin could insert an already-verified payment, skipping second-person verification (and edit the audit log). 7. Dashboard pages relied on their layout for authorisation; Next.js layouts are skipped on soft navigation, so a logged-in student could reach pages that used the service-role client. 8. The public Teachers page silently showed no names. 9. A teacher could record attendance for a student outside the batch. Also upgraded Zod (memory-exhaustion advisory) and overrode Next's bundled PostCSS (advisory): `npm audit` reports 0 vulnerabilities.

## Known limits and recommendations
- **CSP is report-only until you enable it** (see DEPLOYMENT step 6) because it was not verified in a browser.
- **Admins are powerful.** They can read all data and create users. Use MFA for admins (Supabase TOTP; enrolment UI not built), keep the number small, and review `audit_logs`. The database stops admins bypassing payment controls but not reading or exporting data.
- **No malware scanning** of uploaded files (types and sizes are restricted; files are only served as downloads or inline PDF/image/audio/video from a separate origin). Add scanning if students upload to staff laptops often.
- **Temporary passwords** are created by admins and shared out of band; users should change them (link in every dashboard). Consider invite emails instead.
- **Names in PDFs:** standard fonts print `?` for non-Latin characters.
- **Single-factor email verification and WhatsApp consent** are as strong as the mailbox/phone.
- **Rate limits** are per key (IP/user); a determined distributed attacker needs a WAF (Vercel Firewall / Cloudflare).
- **Data protection law:** you process minors' personal data. Get legal advice on consent, retention and deletion requests (e.g. India's DPDP Act, GDPR if you teach in the EU). A "delete my data" tool is not built; deleting a user cascades but payments/receipts must be kept for accounting.
- **Secrets:** rotate keys if exposed. The service-role key must only ever be in server env vars.

## If something goes wrong
Suspected key leak: rotate the key in its provider, update Vercel env, redeploy, review `audit_logs` and provider logs. Suspected account takeover: deactivate the account (Admin), reset the password, review its audit trail. Payment discrepancy: compare `payments`/`payment_transactions` with the Razorpay dashboard (`razorpay_payment_id` is unique); never edit verified rows (the database refuses).
