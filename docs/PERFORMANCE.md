# Performance

## What was measured
`npm run perf` builds a scratch PostgreSQL 16 database with all migrations and a realistic large academy: **2,000 students, 60 batches, 30 teachers, 800 parents, 100,000 attendance rows, 32,000 submissions, 7,000 exam attempts, 50,000 notifications, 2,000 invoices (6,000 installments, 4,000 payments), 5,000 leads**. It then times the queries each role's pages actually run, *under row-level security as that role*. Times are the warm second run, in milliseconds, on a small shared sandbox (so absolute numbers on Supabase will differ; the relative picture is what matters).

## The problem found, and the fix
The first run showed everything admin does is instant (service-role queries, under 3 ms) but **anything running under row-level security was slow**, because each policy called a helper that ran several queries *per row*:

| Query (student / parent / admin page) | Before | After |
|---|---|---|
| Student: my submissions | 6,500 ms | 3 ms |
| Parent: child attendance summary | 6,800 ms | 34 ms |
| Student: attendance summary | 1,800 ms | 34 ms |
| Student: notification list | 2,400 ms | 3 ms |
| Parent: released exam results | 500 ms | 2 ms |
| Admin analytics: fee aging | 1,500 ms | 9 ms |
| Admin analytics: batch health | 640 ms | 28 ms |

Migration `…0010_performance.sql`: row-independent checks became `(select …)` (evaluated once per query), per-row "can this user see student X / batch Y" checks became membership in a set computed once (`visible_students()`, `my_batches()`, `taught_batches()`, `readable_attempts()`), a teacher write policy that also applied to reads was split by command, missing foreign-key indexes were added, and two analytics functions were rewritten as single-pass aggregates. The whole security suite (139 checks) passes unchanged on the rewritten policies, so **who can see what did not change**.

## Current results (final run)
| Role / page | Slowest query |
|---|---|
| Student dashboard, homework, fees, exams, notifications | 34 ms (attendance summary); everything else under 25 ms |
| Parent dashboard | 34 ms |
| Teacher pages | under 2 ms (RLS) |
| Admin lists (students, leads, fees, batches) | under 3 ms |
| Admin analytics page (4 functions) | 90 ms (monthly trend), the others under 30 ms |

## Front end
- Marketing pages (`/`, `/courses`, `/fees`, `/teachers`, `/about`, `/contact`, `/demo`) are **statically generated and refreshed every 5 minutes** (cookie-free public client), served from the CDN. `/courses/[slug]` pages are pre-generated for every published course.
- Shared JavaScript is **103 kB**; typical dashboard pages load 103-117 kB (the speaking page is 182 kB because it includes the Supabase client and recorder). Middleware is 95 kB.
- Heavy data work runs on the server; charts are server-rendered SVG with no chart library; uploads go straight from the browser to storage (no function body limit); signed download URLs avoid proxying files.
- Not measured: real-browser metrics (Lighthouse/Core Web Vitals), real network latency, or Supabase's connection limits under concurrent load. Do a Lighthouse run on staging, and a short load test (e.g. k6) of login + dashboard before launch.

## Capacity notes
- The schema and indexes are sized for thousands of students. Tables that grow without bound are `notifications`, `audit_logs`, `attendance` and `rate_limits` (cleaned daily). Plan an archive/purge job for notifications older than a year if volume grows past about a million rows.
- Keep Vercel functions and Supabase in the **same region** (`vercel.json` pins `bom1`; change it if your Supabase region differs).
- On Supabase, use the pooled connection string if you ever add direct Postgres access; the app itself uses the HTTP API.
- Re-run `npm run perf` after any change to a policy or a migration; a query over about 100 ms in the student/parent sections is a regression.
