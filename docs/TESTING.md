# Testing

## Automated (run on every push by `.github/workflows/ci.yml`)
| Command | What it covers |
|---|---|
| `npm run typecheck` | TypeScript across the app, scripts and tests |
| `npm run test:unit` | Pure logic: fee installments and reminder cadence, payment/webhook signatures, exam grading for all 8 question types, answer sanitising, retry policy, phone matching, WhatsApp template params, email escaping, CSV formula safety, CSRF origin check, PDF safety, certificate PDF, Zod validation behaviour |
| `npm run test:security` | Static audit: every server action and API route authenticates (or is allow-listed with a reason); every dashboard page re-checks its role; the service-role client is only used behind a check; browser code never imports server modules or reads secrets; no secret in a `NEXT_PUBLIC_` name; every env var is documented; no dangerous sinks |
| `npm run test:db` | Applies all migrations to a scratch Postgres and runs ~140 checks as each role (student, parent, teacher, admin, anonymous): isolation, who can read exams/answers/scores/certificates, payment state machine, four-eyes verification, invoice balance integrity, grade tampering, deactivation, append-only audit log, rate limiter, public teacher list, analytics permissions, privileges (no TRUNCATE, anon limited to the catalogue) |
| `npm run check:secrets` | Builds with marker values in every secret and proves none appears in any client bundle or pre-rendered page |
| `npm audit --omit=dev` | Dependency vulnerabilities (CI fails on high/critical) |
| `npm run perf` | Realistic-volume benchmark (see `docs/PERFORMANCE.md`) |

`test:db` and `perf` need a scratch PostgreSQL 16 and `psql` (set `PGHOST`, `PGUSER`, `PGPASSWORD`). They create and drop `casa_test` / `casa_perf`; never point them at a real database.

## Not covered by automation (do these before launch)
There is no browser end-to-end suite, and the integrations were never run against the live services during development. Please test:

**Payments (Razorpay test mode):** success (UPI/card); failed card; close the checkout window after paying and confirm the webhook still marks it paid; pay twice quickly (only one succeeds); try an amount above the balance; full refund (receipt shows REFUNDED and the invoice balance returns).
**Messaging:** opt in to WhatsApp in Notification settings and receive a template message; reply STOP and confirm consent is withdrawn; break the number and confirm it fails, falls back to email, and shows in the outbox; send a message to a number with no consent (must not send).
**Files:** upload each allowed type; try a disallowed type and an oversized file (rejected by the bucket); open a material as a student of another batch (must fail); confirm signed links expire (~60 s).
**Exams:** start an exam, close the tab, reopen (timer continues); let time run out (auto-submits); try to open results before release; try the exam audio URL outside an attempt.
**Speaking:** record on desktop Chrome, **iPhone Safari** and Android Chrome (permission prompts, m4a vs webm); deny microphone and confirm the upload alternative works.
**Roles:** log in as each role and try URLs of the other roles' dashboards (redirected). Deactivate an account and confirm it cannot log in or use an open session.
**Mobile & accessibility:** each dashboard at 375 px wide (tables scroll, nothing cut off); keyboard-only navigation of login, exam and checkout; screen-reader labels on charts and forms; contrast of the red `#D84A4A` on white for small text.
**Browsers:** latest Chrome, Safari (macOS and iOS), Firefox, Edge.
**Backups:** restore a backup into a scratch project once.
