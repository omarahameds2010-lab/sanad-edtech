# Learning Platform — Agent Memory & Rules

## Project Overview

**Multi-tenant white-label learning platform for Egyptian teachers.** One core platform → many teachers (tenants). Each teacher gets their own domain, branding, courses, students, payments, analytics, without forking code.

## Stack

| Layer       | Technology                                                                                                                                                                                   |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web         | Next.js 15 (pinned `^15.0.0`) + App Router + TypeScript                                                                                                                                      |
| API         | NestJS 10 (modular monolith)                                                                                                                                                                 |
| DB          | PostgreSQL + Prisma ORM                                                                                                                                                                      |
| Auth        | JWT (short access) + rotating refresh tokens (HttpOnly cookies)                                                                                                                              |
| Isolation   | Shared DB + `tenant_id` + **PostgreSQL RLS (FORCE ROW LEVEL SECURITY)** — ✅ DB-side complete; **local runtime active as `app_user`** (no SUPERUSER/BYPASSRLS); hosted/Railway activation pending (endpoint retired) |
| Cache/Queue | Redis + Bull (exam-expiry delayed worker; opt-in outbox-dispatch sweep; Redis-backed shared rate-limit counters)                                                                                                         |
| Storage     | Cloudflare R2 / S3 (signing helpers; not part of verified demo)                                                                                                                              |
| Video       | Bunny Stream (implemented) / VdoCipher (stub) / unlisted YouTube (current demo)                                                                                                              |
| Payments    | Paymob, Fawry, Vouchers (live code + local smokes); Instapay/Vodafone/e&money are scaffolding                                                                                                |
| Monorepo    | pnpm + Turborepo                                                                                                                                                                             |
| CI/CD       | GitHub Actions workflow exists; local tests/build are the release evidence                                                                                                                     |
| Infra       | Docker + Terraform (later)                                                                                                                                                                   |

## Current verified release — 2026-12-01

> This block supersedes the 30 November block below, which is kept as an audit trail.

- **Teacher-aware student registration added 1 December 2026.** `POST /api/auth/register` accepts an optional public `tenantSlug` (lowercase slug only). The API resolves it through the `SECURITY DEFINER` `app_resolve_tenant_by_slug()` helper, rejects unknown/inactive slugs with **400 `TENANT_NOT_FOUND`**, and only honours the slug for `STUDENT` accounts — a teacher cannot self-register into another teacher's tenant. The INSERT re-enters `runWithTenantId(targetTenantId, ...)` so PostgreSQL RLS writes the selected tenant, not the shared Host tenant. Host remains the default when no slug is supplied.
- **Teacher-space signup links wired 1 December 2026.** `/teachers/ahmed-gamal` and `/login?tenant=ahmed-gamal` carry the hint to `/signup?tenant=ahmed-gamal`; the teacher-page header and final CTA do the same, and Salih's space uses `sanad-demo`. The signup screen shows the selected teacher and forces the STUDENT role when a tenant hint is present. The generic `/signup` form now requires a STUDENT to choose a teacher space before continuing, so an unprefixed signup cannot silently land in `sanad-demo`; TEACHER registrations keep the Host default. A direct `POST /api/auth/register` with `tenantSlug` is still server-validated.
- **Tester accounts moved into Ahmed's tenant 1 December 2026.** `حمزه اشرف` and `Nour Mohamed Gamal` were moved from `sanad-demo` to `ahmed-gamal` in the local database; their 1 and 2 stale sessions were deleted so they must log in again. They have no enrollments, submissions, exam attempts, or lesson progress, so no related rows needed moving. Local DB now has **2 tenants**, **5 users** (2 Salih + 3 Ahmed), **7 published courses**, **1 enrollment**, 1 video, 5 exams, 1 assignment, 1 voucher, 0 orders/payments. A pre-move backup was written to `backups/sanad-demo-20261201-144743.dump`, and a post-move backup to `backups/sanad-demo-20261201-152919.dump` (both gitignored).
- **Verification 1 December 2026.** API **442/442** (46 suites; 3 new registration tests), web **181/181** (13 files), root build **4/4**. The live API was rebuilt and restarted against the local `app_user` database; `/api/health` returned **200** locally and through `https://sanad-edtech.vercel.app`. A live registration probe with `tenantSlug=ahmed-gamal` returned **201** and the row was confirmed under `ahmed-gamal`, then deleted; an unknown slug returned **400** with no row.
- **Supabase tester accounts copied 1 December 2026.** `حمزه اشرف` and `Nour Mohamed Gamal` were copied into Supabase `public.users` under `ahmed-gamal` with the same IDs, password hashes, role and status; they have 0 sessions and 0 enrollments there. Supabase now has **2 tenants**, **5 users**, **7 published courses**, `app_user` with no SUPERUSER/BYPASSRLS, **11/11** migrations and RLS isolation e2e **5/5**. The live API is still local `:3002` behind the Cloudflare quick tunnel, so live sessions and future writes still go to the local database; local resets can still delete these accounts and PC shutdown still causes a live **502**. Supabase cutover is the next persistence step.
- **Cross-tenant /courses catalog + two-mode redesign 1 December 2026.** `apps/web/app/(public)/courses/page.tsx` + `CatalogPageContent` replaces the flat list with compact header/search, sticky subject rail + filters, Discover/Results on one URL, uniform generated CSS/SVG cards, real Arabic/English labels, per-user progress separate from the public cache, and mobile sheet. Next intercepting route `@modal/(.)[slug]` adds keyboard-safe Quick View; direct `/courses/[slug]` unchanged. Nullable `Course.subject/term`, migration `20261201120000_course_catalog_taxonomy`, `GET /api/v1/public/catalog`, and optional `subject/term` authoring DTOs were added. `getPublicCatalog` uses `app_list_active_tenant_ids()` + explicit per-tenant `applyTenantContext` transactions, returns only `PUBLIC/PUBLISHED` safe fields and real counts/facets, preserves FORCE RLS/`app_user`. Current data has `subject='arabic'`, no `term`; missing filters hide. No new dependency, no invented metrics, no enrollment/checkout/lesson changes. See `docs/COURSES-CATALOG.md`. Verification: API **444/444**, web **195/195**, root build **4/4**, Supabase RLS **5/5**, local `GET /api/v1/public/catalog` 7 + `/api/v1/public/courses/arabic-2-bacc-term/structure` 200. CWV/full viewport matrix not measured.
- **Still open.** Supabase runtime cutover (live writes/sessions), choosing Hamza/Nour's courses/enrollments, Ahmed's professional photo and real course prices, stable tunnel/hosted API, external outbox/video/payment sandbox proofs.

## Previous verified release — 2026-11-30

> This block is historical; the 1 December block above is current.

- **Live 502 fixed 30 November 2026.** The Vercel build was still baking the previous quick-tunnel fallback. The current fallback (`https://lyrics-following-preparation-namespace.trycloudflare.com`) was committed as `0004242` and pushed; the Ahmed teacher space followed in `e39fc8d`. Live `/api/health` is **200** (`database: up`), `/teachers/ahmed-gamal` is **200**, `/teachers/saleh-hussein` is **200**, and the live public course endpoint returns the Ahmed course with teacher `مستر أحمد جمال`, 2 lessons, and 1 exam.
- **Ahmed Gamal teacher space.** `/teachers/ahmed-gamal` is a real, normal teacher space (not a preview): warm burgundy/brass identity, monogram «أ», hook «اللغة العربية مش حفظ… فهم، تدريب، ودرجة.», and four real API-backed courses (`arabic-2-bacc-term`, `arabic-2-bacc-month`, `arabic-1-sec-term`, `arabic-1-sec-month`) in a 2×2 grid. Ahmed is first in the landing selector and `/teachers`; Salih's page explicitly selects `saleh-hussein`. The sitemap includes both. The courses are **free (0 EGP)** until Omar supplies real prices. The professional photo is deferred; the monogram is intentional.
- **Ahmed's real account 30 November 2026.** The TEACHER user `مستر أحمد جمال` now uses the real phone and password supplied by Omar. The phone is stored only in the gitignored `apps/api/.env` as `AHMED_TEACHER_PHONE`; the password is stored there as `AHMED_TEACHER_PASSWORD`. Neither value is in this repository or documentation. `seed-ahmed.ts` loads those variables and updates the existing Ahmed user by name/role (so resets do not create a duplicate). The public fallback for a fresh checkout remains `01000000003` / `Ahmed-Arabic#2026`; never commit the real credentials. Both the local and Supabase users were updated, and a live login through the web domain returned **200** with role `TEACHER`.
- **Demo database.** Local Docker DB has **1 tenant (`sanad-demo`), 3 users, 7 published courses** (3 Salih + 4 Ahmed), 3 active enrollments (the free base course plus two Ahmed courses opened by the demo student), 1 video, 5 exams, 1 assignment, 1 voucher, and 0 orders/payments. The paid `arabic-3-prep` course remains unenrolled. `seed-ahmed.ts` / `scripts/demo/seed-ahmed.ps1` are idempotent and wired into `seed.ps1`/`reset.ps1`; reset/doctor expectations are 9 migrations, 3 users, 7 published courses.
- **Supabase hosted DB prepared 30 November 2026.** Project ref `cqptxjpckpqtjbqzefnj`, Session pooler `aws-1-eu-west-1.pooler.supabase.com:5432`. All **9/9** migrations applied, producing **44 tables, 138 RLS policies, 43 RLS-enabled tables**. The `app_user` role has `LOGIN`, no SUPERUSER, and no BYPASSRLS; its URL is `SUPABASE_APP_URL` in `apps/api/.env` (gitignored). The demo seed (Salih + Ahmed) applied: 1 tenant, 3 users, 7 published courses, 1 enrollment, 1 video, 5 exams, 1 assignment, 0 orders/payments/redemptions. RLS isolation e2e passed **5/5** against Supabase. The live API is **still** the local `:3002` + tunnel; Supabase is prepared, not the live runtime, so hosted API cutover and the PC-off requirement remain pending.
- **Verification.** Web production build **28 pages** passed 30 November 2026 (both teacher slugs). The last full suites are API **416/416** (46 suites) and web **159/159** (12 files); the new work is web UI + seed data, with no new API runtime logic. Live checks: `/api/health` **200**, Ahmed page **200**, live course structure **200**, landing shows Ahmed, and the real Ahmed login **200**. The quick tunnel is temporary; the watchdog's auto fallback sync will keep skipping while unrelated tracked working-tree changes remain, so the fallback was synced manually.
- **Still open.** Hosted API (no provider/card yet), stable tunnel, Ahmed's photo and prices, the older welcome-card/auth/hosting batch still uncommitted, and real external outbox/video/payment sandbox proofs. The local runtime remains `app_user` with RLS active.

## Previous verified release — 2026-11-24

> Canonical document: `docs/CURRENT-STATE.md`. This is the state to use for answers and documentation. Older entries below are an audit trail.

- **Outbox delivery Phase 1 added 20 November 2026 (`fe56e64`), dead-letter admin API added 22 November 2026, optional dead-letter alerting added 23 November 2026, tunnel fallback synced 24 November 2026:** migration #9 adds `nextAttemptAt`, `deadAt`, the due-row index, and `app_list_active_tenant_ids()` - a `SECURITY DEFINER` function returning tenant IDs only. A tenant-scoped `outbox-dispatch` Bull sweep re-enters each tenant’s RLS scope and delivers HMAC-SHA256-signed HTTP events with retry/backoff and dead-letter state. It is **disabled by default** unless both `OUTBOX_WEBHOOK_URL` and `OUTBOX_WEBHOOK_SECRET` are set. The optional dead-letter alerter is idle unless both `OUTBOX_ALERT_WEBHOOK_URL` and `OUTBOX_ALERT_WEBHOOK_SECRET` are set; an alert failure is logged and never changes the dead-letter row. A real local HTTP sink proof passed **5/5** (valid HMAC + `publishedAt`, 500 retry then success, permanent 4xx dead-letter, no redelivery, ADMIN list/requeue under RLS, and a payload-free HMAC dead-letter alert). `GET /api/v1/admin/outbox/dead-letters` and `POST /api/v1/admin/outbox/dead-letters/:eventId/retry` are ADMIN-only, tenant-scoped under RLS, omit payloads, reset the retry budget, and audit each retry; teachers get **403** and anonymous callers **401** (verified live, re-checked 24 November 2026). No external receiver is configured, so external delivery is **not** live-proven. Details: `docs/OUTBOX-DELIVERY.md`.
- Web runtime code is the Sprint 2 paid-checkout release (`aa4d2bc`) plus the tunnel fallback sync (`1fbc7e8`, config only), the UTF-8 comment cleanup (`7ca1ed3`, config only), the teacher analytics workspace (`665ecc2`, 17 November), the latest fallback syncs (`0fffd90` on 18 November, `2333c2e` on 19 November, the 20 November sync in this release, `d633bd1` on 22 November, `f50bc35` on 23 November, and the 24 November sync in this release, config only), and the API outbox code (`fe56e64`, API only) plus the outbox dead-letter admin API (`5544df5`, 22 November 2026, API only) and optional dead-letter alerting (`8191b03`, 23-24 November 2026, API plus the 24 November fallback sync); later docs-only commits may be newer on `main`. Web is live at `https://sanad-edtech.vercel.app`; the current demo API is the local compiled NestJS API on `:3002` exposed through the Cloudflare quick tunnel recorded in `apps/web/next.config.mjs` (the URL changes on restart). The Railway API endpoint returns **404 `Application not found`**; treat it as retired. The local API runtime connects as `app_user` (no SUPERUSER/BYPASSRLS) and logs `DB runtime role: app_user (superuser=off)`; `MIGRATION_DATABASE_URL` is used only by migrations/seeds.
- `/api/health` through the web domain is **200** with database **up**. `/demo` is **200**; one-click student and teacher access, the demo banner, the paid checkout page, and the direct-enroll **402** guard were re-verified live on 15 November 2026 after the autostart/fallback-sync test. The real teacher analytics workspace (`/teacher/analytics`) was added, deployed, and live-verified on 17 November (Arabic page with real tenant data; 7/30/90 range selection, with the 90-day option disabled by the Starter retention cap). The authenticated live smoke passed **8/8** on 15 November, was re-run **8/8** on 16 November, passed **8/8** through the live domain on 17 November, **8/8** on 18 November after the exam-expiry deploy, **8/8** on 19 November after the Redis rate-limiting deploy, and **8/8** on 22 November after the outbox and dead-letter admin releases, **8/8** on 23 November after the tunnel fallback sync, and **8/8** on 24 November after the alerting release and fallback sync; `pnpm demo:doctor` passed **10/10** on 16 November, **10/10** again on 17 November, **10/10** on 18 November after the docs and worker were pushed, **10/10** on 19 November after the Redis throttler and demo cleanup, and **10/10** on 22 November after the outbox release and Vercel redeploy, then **10/10** after the dead-letter admin commit, **10/10** on 23 November 2026 after the tunnel fallback sync (`f50bc35`), and **10/10** on 24 November after the alerting release and fallback sync. The branded Arabic 404 was verified live in Sprint 1.
- The local Docker database has **9/9** migrations and 3 published courses. Sprint 2 makes `arabic-3-prep` **199.00 EGP** with course-scoped voucher **`SANAD-2026`**; `arabic-1-prep` remains free and enrolled for the 90-second path. Final demo state after the 16 November reset: 1 tenant (`sanad-demo`, ID `05587220-79b3-4f8f-9a66-b7bf5338c176`), 2 users, 3 published courses, 1 free enrollment, 0 paid enrollment, 0 orders/payments/redemptions, 1 voucher, 1 video, 0 outbox rows; the paid course is intentionally unenrolled so checkout can be demonstrated.
- Tests: **416/416 API** (46 suites), **159/159 web** (12 files), build **4/4**; the API/web suites and build were re-run on 23 November 2026 after optional dead-letter alerting was added on top of outbox delivery, the dead-letter admin API, Redis-backed rate limiting, and the exam-expiry worker. RLS isolation e2e **5/5** as `app_user`, re-run 23 November 2026 after optional alerting; a voucher checkout and a signed Paymob webhook round trip both completed under RLS, then the database was reset to the clean demo state. Outbox local-sink e2e **5/5** (HMAC + `publishedAt`, 500 retry then success, permanent 4xx dead-letter, no redelivery, ADMIN list/requeue under RLS, and a payload-free HMAC dead-letter alert). The video webhook route has 6 unit tests (signature, tenant scoping, status update, stale/replay handling, malformed payloads); the exam-expiry worker has 6 unit tests plus service scheduling/race coverage; the Redis throttler/config helper has 8 unit tests; outbox delivery has transport/dispatcher/scheduler/admin/alerter service tests plus the e2e proof.
- Server-side exam expiry added 18 November 2026 (`bacce7e`): `startExamAttempt` schedules a delayed Bull job (`exam-expiry`) about 5 seconds after `expiresAt`; the processor re-enters `runWithTenantId()`, updates only a still-`IN_PROGRESS` attempt to `TIMED_OUT`, and is idempotent under retries. A queue failure never fails exam start; the client timer remains the normal path. `submitExamAttempt` returns the timed-out result instead of a 404 when the worker won the close race. Live proof: a temporary 1-minute exam returned `expiresAt = startedAt + 60s`, a Redis delayed job was visible, and the attempt became `TIMED_OUT` at 65 seconds with `timeRemainingSeconds = 0`; the temporary lesson/exam/entitlement/idempotency rows were removed and the demo DB counts were unchanged.
- Redis-backed rate limiting added 19 November 2026 (`85ffc62`): `ThrottlerModule` now uses `RedisThrottlerStorage` instead of the in-memory default. One Lua script does `INCR` + `PEXPIRE` atomically under `sanad:throttle:<hashed-key>`, so all API instances share the same 120/min route ceiling and the stricter login/register/refresh limits. If Redis is unavailable, it logs once and falls back to the per-instance store instead of returning 500s; distributed counting resumes after reconnect. Live proof: 12 invalid logins from one synthetic `X-Forwarded-For` IP returned **401×10 → 429×2** with `Retry-After`, and the Redis key had a ~59s PTTL. The test key was deleted; the forwarded client IP remains a best-effort key, not an authorization boundary.
- Sprint 2 shipped: a server-side **`402 PAYMENT_REQUIRED`** guard for paid direct enrollment; shared idempotent enrollment writes (`source: purchase` / `voucher`) inside payment and voucher transactions; structured voucher error codes; the `/checkout/[slug]` voucher page; and paid-course CTAs. No schema or migration changed. The live voucher flow was verified on 14 November (order/intent **201**, “تم تفعيل الكورس”) and the test purchase was removed so the demo remains unenrolled; the checkout page and `402` guard were re-verified after the fallback sync.
- RLS runtime activation (16 November 2026): `PrismaService` now reads `DATABASE_URL` only; `start.ps1` passes `app_user` to the API and keeps the owner URL for migrations/seeds; startup logs the DB role and warns on a superuser. `WebhookInboxService` captures the request tenant ID and re-enters `runWithTenantId()` around async `setImmediate()` processing and retries. Evidence: RLS e2e **5/5**, voucher checkout `success: true` + one ACTIVE paid enrollment, signed Paymob webhook → **PROCESSED** event/order CONFIRMED/payment PAID/2 ledger rows; both flows were followed by a reset. `pnpm demo:reset` is now the destructive reset (backup → migrate → remove RLS test tenants → truncate → seed free + paid demo → verify); it preserves `tenants`, `tenant_domains`, and `_prisma_migrations` so the tenant ID/cache stay valid. `pnpm demo:seed` is the idempotent backfill. It exited **0** twice.
- Demo tooling: `pnpm demo:reset` is the destructive reset (automatic backup → migrate → truncate → seed free + paid demo → verify); `pnpm demo:seed` is the idempotent backfill; `pnpm demo:paid` reapplies only the paid course + voucher via `scripts/demo/seed-paid.ps1`; `docs/DEMO-STABILITY.md` has the runbook. The 90-second student path still starts from `/demo` and the free course. `start.ps1` now probes API health with `Invoke-WebRequest` instead of `curl.exe`, so a connection-refused native stderr line cannot abort the retry loop. The Windows Startup entry is installed with `-Tunnel cloudflared -Watch -SyncFallback`: on a URL change the launcher updates the fallback, commits only that file on clean `main`, pushes, and Vercel redeploys. It retries `git fetch`/`git push` if the logon network is not ready; the log is `%TEMP%\sanad-local\vercel-sync.log`. The autostart/sync path was exercised on 15 November 2026 (new tunnel, commit `14a82df`, live health **200**) and again overnight on 16 November when the tunnel restarted (commit `1fbc7e8`, live health **200**). `pnpm demo:doctor` is the one-command preflight (Docker/containers, local API, tunnel, live pages, watchdog, Startup entry, git sync, fallback match, and demo DB state) and passed **10/10** on 16 November and **10/10** again on 17 November after the analytics deploy. A cold Docker test stopped Docker Desktop, the hidden watchdog restarted Docker/PostgreSQL/API, and live health returned **200** in about 40 seconds. A 0.26 MB local database backup was written to the gitignored `backups/` folder on 15 November and restore-tested on 16 November into a temporary database (44 tables, 138 RLS policies, 43 RLS-enabled tables, 8 migrations, 2 users, 3 published courses, 1 enrollment, 0 orders/payments/redemptions); new backups were written automatically before the 16 November resets (`sanad-demo-20261116-010851.dump`, `sanad-demo-20261116-012118.dump`); the temporary database was dropped. AC sleep and hibernate were set to Never on 16 November (battery sleep remains 10 minutes), so keep the laptop plugged in and its lid open. A full logon simulation stopped the watchdog, tunnel, API, and Docker Desktop, launched the installed Startup `SANAD-Demo.cmd`, and recovered live health to **200** in about 70 seconds. An actual Windows logoff/reboot was not performed.
- Sprint 1 remains: `scripts/demo/start.ps1`, `stop.ps1`, `smoke.ps1`, `backup.ps1`, and `install-autostart.ps1`, exposed as `pnpm demo:*`; `apps/web/next.config.mjs` resolves `API_PROXY_TARGET` / `DEMO_TUNNEL_ORIGIN`, strips invisible Unicode marks, and logs the build target. The quick-tunnel fallback is auto-synced but remains temporary until a stable domain is verified.
- Teacher analytics workspace added 17 November 2026: `/teacher/analytics` is a real Arabic page backed by `GET /api/v1/teacher/analytics/overview?days=7|30|90` under the new tenant-scoped `AnalyticsModule` (`@CanReadAnalytics()`). It derives every number from the tenant's own published courses, active enrollments, lesson progress, assignment submissions, exam attempts, pending grading, and recent activity. The window is clamped by the tenant plan's analytics retention (`sanad-demo` is now seeded as `starter`, so 30 days; the 90-day button is disabled). No schema or migration change. Local endpoint returns 7/30/30 for requests 7/30/90; the deployed page was browser-checked at 1000px with real tenant data, working 7/30 controls, and no horizontal overflow. Live smoke **8/8** and doctor **10/10** after the deploy.
- Mock teacher screens are gone: `/teacher/analytics` is the real analytics workspace; course builder/preview/publish redirect to the real course workspace; analytics is in the teacher nav; dead creation commands were replaced. Root `not-found.tsx`, `error.tsx`, and `loading.tsx` render branded dark/light system pages.
- Open: stable ngrok domain (the current quick-tunnel URL changed on 15–16 November, again on 18 November, again on 19 November, again on 20 November, again on 22-24 November; it is still temporary, though autostart + fallback sync recover it automatically with a Vercel redeploy); voucher-only checkout for the demo, with a real Paymob/Fawry sandbox charge and refund still P2; hosted RLS activation only if the API is redeployed (local runtime is active; Railway is retired); a real Bunny webhook round trip (the route is implemented and unit-tested, but no Bunny library is configured in the demo); **outbox external delivery** (Phase 1 is local-only and disabled by default), reconciliation worker, dead-letter UI, an external alert target, and other known gaps below remain open. The dead-letter list/retry API and an optional payload-free alert webhook are implemented; the webhook is local-sink-proven only. The hidden watchdog is running (24 November 2026); the 24 November tunnel change (`surgical-mask-arrangements-trivia`) was synced with the fallback in this release.
- Sprint 2 changed enrollment/settlement wiring only. The 20 November outbox release adds migration #9, the opt-in dispatcher, and its tests; it does not change payment, enrollment, RLS-policy, video-webhook, or provider behavior.

## Previous verified release — 2026-10-28

> Historical state. Superseded by the 2026-11-15 block above; the details are kept as an audit trail.

- Production branch `main`. Web runtime code `cd03fb0` (web-only SANAD grading selector on top of `5ac122d`; Vercel auto-deploy; later docs-only commits do not change runtime code). API deployment `5ac122d` via manual `railway up` (deployment `16a33f07-f1dd-404f-b110-ba4497ac7408`, status SUCCESS). Web `https://sanad-edtech.vercel.app`; API `https://sanad-edtech-production.up.railway.app`.
- `/api/health` = **200**, database **up**; `sanad-demo` has 3 published Arabic prep courses + exam/assignment. The demo assignment is now `maxAttempts=2`; the demo student has submitted attempts 1 and 2 from the production smoke.
- Tests: **357/357 API** (35 suites) on production code, **147/147 web** (10 files) on `cd03fb0`, build **4/4**.
- 43 Prisma models, **8 migrations** (migration #8 applied 28 October 2026), 138 RLS policies / 43 tables.
- RLS runtime **inactive** (runtime uses owner/superuser URL); outbox has no dispatcher; no video webhook; no Bull processors. Railway did not auto-deploy the 28 October push; the API deploy was manual and remains manual until the integration is fixed.
- Student curriculum/lesson redesign shipped (Heritage Manuscript); dark default + light mode; session restore on reload.
- Demo passwords remain in `docs/CURRENT-STATE.md`; this file intentionally does not repeat them.
- SETH-9 advanced controls (post-quantum signing, ZK delivery, homomorphic grading, active deception, crypto-shredding) are **roadmap-only**, not implemented; see `docs/SETH-9-ROADMAP.md`.

### Deployed hardening — 2026-10-28

- Branch `feat/security-quick-wins` adds a global per-IP `@nestjs/throttler` guard: 120/min per route, login 10/min, register 5/min, refresh 30/min; health/readiness and payment webhooks opt out.
- It also redacts `assignment`/`exam`/`videos` from locked student lesson payloads and returns `403 LESSON_LOCKED` from student assignment/exam view/enter endpoints unless a per-student grant exists.
- Authoring reads now require `update`: `GET /api/v1/exams/:examId`, the generic assignment read, teacher lesson routes, and legacy lesson routes. Student lists return navigation metadata only; pre-start exam views withhold the question paper but expose `questionCount`.
- (Historical on the storage point) Throttler storage was in-memory per API instance; it was replaced by Redis-backed shared storage on 19 November 2026. Forwarded-header client IPs remain best-effort, not an authorization boundary.
- Deployed in production on 28 October 2026. Pre-merge evidence: API **344/344** (34 suites), web **137/137**, build **4/4**, login-limit smoke `401`×10 → `429` with `Retry-After`. Production evidence: student assignment list is metadata-only, the locked-assignment card renders in dark/light, and `403 LESSON_LOCKED` guards the assessment view/enter paths. Rate limits are now Redis-shared (19 November 2026); hostile-proxy tuning remains open.

### Deployed assignment retakes — 2026-10-28

- Branch `feat/assignment-retakes` merges `feat/security-quick-wins` (merge commit `a26d946`) and carries the retake lifecycle.
- Migration #8 (`20261027000001_assignment_retakes`) adds `attemptNumber`, `startedAt`, nullable `submittedAt`, the `IN_PROGRESS` submission status, and replaces the one-row unique key with `(assignmentId, studentId, attemptNumber)`. Existing rows are backfilled as submitted attempt #1 with `startedAt = submittedAt`.
- Active work is an `IN_PROGRESS` row with `submittedAt = null`; submitting sets the final timestamp. The student view/timer and teacher queue use the active marker, and teacher/student history excludes in-progress rows from grading.
- The API enforces `maxAttempts`, starts attempt N+1 after a completed attempt, checks an active attempt before the max-attempt count (`409`, not `400`), derives the next number from the highest stored attempt (gap-tolerant), and converts a concurrent duplicate insert into `409`. The web runner labels the next start as a new attempt; the teacher queue displays the attempt number.
- Student overview fixes: completion uses `submissions.some((s) => s.submittedAt !== null)`, an active attempt outranks an older grade in status/CTA, result review scans every attempt, and `LESSON_LOCKED` renders a prerequisite lock card instead of a failure state.
- Deployed in production on 28 October 2026. Pre-merge evidence: API **353/353** (34 suites), web **145/145** (9 files), API/web `tsc --noEmit` clean, build **4/4**, fresh local PostgreSQL migration chain **8/8**, a legacy-shaped database backfilled as attempt #1 (`startedAt = submittedAt`), `prisma migrate diff` no drift, retake HTTP smoke (attempt 1 → submit → attempt 2 → max-attempt 400 → teacher queue excludes active), concurrent-start smoke **201/409** with one active row, and browser QA: active attempt #2 with a prior grade showed «قيد الحل», «متابعة الحل», secondary «مراجعة المحاولة السابقة», and 100% completion; a locked assignment showed «مقفل» and «سلّم الواجب السابق أولًا» in dark and light themes with no horizontal overflow.
- Production evidence: a custom-format dump + globals was restore-tested into local PostgreSQL 18 (44 tables, 3 courses, 1 submission, 7 migrations at backup time); migration #8 applied (**8/8**); production retake smoke **31/31** (metadata-only list, concurrent start **201/409**, attempts 1 and 2 submitted, third start **400**, teacher queue excludes `IN_PROGRESS`, health **200**). Final DB state: 3 submissions (2 at attempt 1, 1 at attempt 2), 0 in progress, 0 null timestamps; demo assignment `maxAttempts=2`.

## ⚠️ Verified Reality (audit trail — current release is above)

> Full report: `docs/AUDIT-2026-10-16.md`. The dated entries below are kept as an audit trail. Use the **Current verified release — 2026-11-16** block above for today's runtime.

**Railway go-live — 2026-10-20 (API is LIVE).** API live at `https://sanad-edtech-production.up.railway.app` — verified `/api/health` **200** (`{"status":"ok","database":"up"}`), teacher login `01000000001` **200**, `/api/tenants/current` → `sanad-demo`, `/api/v1/teacher/courses` → 3 seeded courses. Two root causes fixed:
1. **Tenant middleware path bug (`9f57ee8`).** `TenantResolverMiddleware` checked `req.path.startsWith("/api/health")` — but Nest mounts `forRoutes("*")` middleware under the global prefix (`app.use("/api/*")`), and Express rewrites `req.path` to `/` inside a wildcard mount. The exemption never matched: every cloud request (including health) hit tenant resolution and 404'd with `Tenant not found` until `tenant_domains` had the host. Fix reads `req.originalUrl` (`apps/api/src/modules/tenants/tenant-resolver.middleware.ts`), regression spec `tenant-resolver.middleware.spec.ts` (4 tests), api suite **311/311**.
2. **Railway build pipeline.** Config-as-code (`railway.json`) is deprecated (Railway docs: sunset 2026-12-01; builder values now RAILPACK/DOCKERFILE only) and the Nixpacks auto-plan for this pnpm monorepo failed with `No start command could be found`. The repo now builds via a root `Dockerfile` (Railway always builds with a Dockerfile when present; `nixpacks.toml` kept as fallback) running the exact local chain: `pnpm install --frozen-lockfile --prod=false` → `pnpm --filter api exec prisma generate` → `pnpm --filter api run build` → `node apps/api/dist/src/main` (`883a853`, `892c557`). Note `tsconfig.base.json` does NOT exist at repo root — do not reference it in Docker COPY.

**Vercel go-live — 2026-10-20 (web is LIVE).** `main` was fast-forwarded to the go-live branch (`main` == `feat/go-live-deploy` == `a6f19ca`), so the Vercel project (`sanad-edtech`, Production Branch `main`) serves it: **`https://sanad-edtech.vercel.app`** — production deployment Ready and public (preview URLs stay behind Vercel Authentication). Verified live from outside: home page **200**; **`/api/health` through the domain → 200** `{"status":"ok","database":"up"}` (the `/api/*` rewrite proxies Vercel → Railway); a browser-shaped login POST through the domain reaches tenant resolution + the CSRF guard and is rejected **403** while `ALLOWED_ORIGINS` is unset — fail-closed, not silent. Root cause fixed (`a6f19ca`): the first production build ran without `API_PROXY_TARGET`, so `next.config.mjs` baked `http://localhost:3002`, and Vercel refuses to proxy to a private host (`X-Vercel-Error: DNS_HOSTNAME_RESOLVED_PRIVATE`) — every `/api/*` call on the domain 404'd (user-visible as the login screen's connection error). Both web env dependencies now have Vercel-aware fail-safe defaults — `apps/web/next.config.mjs` (proxy target → `https://sanad-edtech-production.up.railway.app`) and `apps/web/app/lib/api.ts` (browser same-origin `""`; server → production origin on Vercel because Node fetch cannot resolve relative URLs; `localhost:3002` elsewhere) — so a Vercel deploy no longer depends on env vars at all (they still override when set). Evidence: web tests **85/85**; `next build` EXIT 0 with and without `VERCEL=1`; the `VERCEL=1` routes manifest bakes destination `https://sanad-edtech-production.up.railway.app/api/:path*`. **Remaining:** none — closed the same day. `ALLOWED_ORIGINS=https://sanad-edtech.vercel.app` is set on the Railway service; note a hand-typed value was rejected until it was deleted and re-created by **pasting the clean ASCII value** (invisible Unicode marks — U+200E/U+200F/U+200B/U+FEFF — survive `.trim()` and kill the guard's exact matching; the dashboard shows them invisibly). Verified through the domain afterwards: `POST /api/auth/login` → **200** (teacher, role `TEACHER`, access token issued), `/api/tenants/current` → **200** `sanad-demo`, `/api/v1/teacher/courses` → **200** with **3** PUBLISHED courses (inside the `data` array).

**Web session persistence — 2026-10-20 (`d2d9258`, `de74f5d`).** The SPA held the access token in React memory only, so every hard reload silently emptied the authenticated pages: the teacher greeting fell back to «أستاذ», KPIs read 0, and the grading queue stayed on «جارٍ قراءة طابور التصحيح…» forever (the effects are gated on `token`). Root cause confirmed in a real browser. `AuthProvider` now restores on mount — `POST /api/auth/refresh` (HttpOnly cookie) → `GET /api/users/me` → state — and exposes a `ready` flag; the teacher layout redirects to `/login` after a failed restore (deny by default) and the student page shows the skeleton until `ready`. The greeting renders `أستاذ ${userName}`. Logout now calls `POST /api/auth/logout` first, because an in-memory logout is undone by the next reload (verified: logout → refresh **401** → `/student` shows «سجّل الدخول أولًا»). Seed names are env-overridable (`DEMO_TEACHER_NAME`, `DEMO_TENANT_NAME`) for a real teacher persona. Browser E2E: login → «صباح الخير، أستاذ صالح حسين» → reload → name + 3 published courses restored; web tests **86/86**; `next build` EXIT 0.

**Student Academic Light Mode — 2026-10-24 (`a60fc3f`, web LIVE).** The student Topbar now has a thin Moon/Sun toggle at the far left. Theme defaults to **dark**, persists in `localStorage` under `sanad:theme`, and is applied pre-paint through `html[data-theme]` (inline bootstrap in `apps/web/app/layout.tsx`, no flash). `ThemeProvider` + `useTheme()` live in `apps/web/app/lib/theme-provider.tsx`; `toggleTheme()` reads the painted DOM attribute before flipping, so the first click after reload works. Every light rule is scoped under `html[data-theme="light"]` in `apps/web/app/globals.css` (parchment `#F7F4EB/#F4EFE3`, emerald `#047857/#065F46`, ivory `#FFFFFF`, hairline `#E4E2DB`, emerald asteroids ≤ 0.04), so the graphite dark register is untouched. No backend, schema, or migration change. Local proof: web tests **101/101**; root `pnpm build` **4/4** after regenerating the stale local Prisma client (no code change); CDP QA at 1440/1000/390 across dashboard, assignment list/runner/result, courses, exams, profile, confirm dialog, and submission theater in both themes with no document-level horizontal overflow. Live: `https://sanad-edtech.vercel.app/login` includes the pre-paint theme script; the deployed production CSS contains `--hl-bg`; `/api/health` **200**.

**Student curriculum / lesson redesign — 2026-10-25 (`4951e49`, web LIVE).** The student course page is now a manuscript-like curriculum board (`/student/courses/[id]`) with real task counts, section/lesson rows, task chips, progress, and direct assignment/exam/lesson links. The lesson workspace (`/student/lessons/[id]`) handles video, exam brief, assignment brief, and locked-video prerequisite state, with dark/light parity and mobile layouts. Browser QA at 1440/1000/390 verified course tasks/links, video lesson, exam brief, assignment brief, locked-video state, and theme toggle; final local evidence: `tsc --noEmit` EXIT 0, web **137/137**, root build **4/4**. This replaces the old “cards on a dark stage” description in earlier notes.

**Seed state (Railway DB):** `pnpm seed:path2` applied with `PROD_TENANT_DOMAINS=sanad-edtech-production.up.railway.app` (teacher `01000000001` / `Joker-Arabic#2026`, student `01000000002` / `Student123!`, 3 Arabic prep courses, exam + assignment). Local `.env` `DATABASE_URL`/`MIGRATION_DATABASE_URL` reach this DB (**8/8 migrations**). The demo assignment is set to `maxAttempts=2`; the demo student has submitted attempts 1 and 2. That Railway runtime connected as the DB owner; it is historical, and the endpoint is now retired. The current local demo runtime connects as `app_user` (see the current release block).

**Credential incident — resolved; rotation pending (2026-10-16 evening).** Commit `78b9d69` (pushed) fixed `apps/api/src/modules/tenants/prisma.service.ts` to read `MIGRATION_DATABASE_URL` / `DATABASE_URL` from env. Same day: the working-tree leak in `apps/api/prisma/seed-path2.ts` was reverted and `apps/api/srv.txt` deleted — `git status` clean, git history never contained the secret. **By hand only:** rotate the Railway DB password in the dashboard. Never paste credentials into source, logs, or chat.

**Migrations + RLS + token binding — landed 2026-10-16 evening:**

- **`prisma migrate deploy` on a fresh DB — FIXED (`618aa0a`).** Real baseline `0_init` (42 tables) + `migration_lock.toml` committed; verified 5/5 migrations on a clean PostgreSQL 17.
- **RLS — DB-side complete + runtime injection wired (`cb23a97`, `95020fe`).** `20261016000000_rls_hardening` installs camelCase policies on all 42 application tables + FORCE (only `_prisma_migrations` exempt) + creates the `app_user` role behind a superuser check; the broken loose `init_rls.sql` was deleted (never applied — wrong column names). `20261016000001_tenant_resolution_fn` adds `app_resolve_tenant_by_domain` (SECURITY DEFINER) used by the pre-auth middleware. Runtime: `TenantResolverMiddleware` wraps each request in AsyncLocalStorage; `PrismaService` returns a `$extends` proxy that executes every op in a short transaction right after `set_config('app.tenant_id', <id>, true)`; interactive `$transaction` sites call `applyTenantContext(tx)` explicitly.
- **Live proof (local PostgreSQL 17, as `app_user`):** repo's own `test/rls-isolation.e2e-spec.ts` green **5/5** (scoped SELECT; cross-tenant UPDATE/DELETE = 0 rows; cross-tenant INSERT rejected; empty context = 0 rows) after fixing the spec's stale Prisma array-args form; 134 policies / FORCE on 42 tables verified via SQL; compiled-service E2E 7/7; api suite **187/187**.
- **JWT `tenantId` vs request Host — FIXED (`f1aaa58`).** `passReqToCallback` rejects tokens whose `tenantId` mismatches the host-resolved tenant, or when host context is absent; 5 regression tests.
- **Feature flags — FIXED (`e9227bc`).** `checkFeatureFlags` accepts both raw booleans and `{enabled,value}` objects. Regression tests cover both shapes.
- **Payment webhooks — revived (`d22379b`) and round trip closed (bundle B, `035a838` + `7ebc124`).** `rawBody: true` + `rawPayload` column (migration #6) + dedup keyed on the provider event id + Paymob field-concatenation HMAC + `timingSafeEqual` length guards + paymob/fawry registered from env credentials. **Bundle B:** completion runs in ONE transaction — `EntitlementsService.grantEntitlement/grantCourseEntitlement` and `OutboxService.publish` accept an optional `Prisma.TransactionClient`, so a mid-flight failure rolls back atomically and a retry resumes; PENDING idempotency claims **resume** (only a stored `response` means completed); a paid delivery with no `PROCESSING` intent and nothing settled **FAILS visibly** (`INTENT_NOT_FOUND`, retryable via `retryFailedWebhooks`, which now skips `SIGNATURE_INVALID` rows); and a queue rejection can no longer kill the process. Live proof: bundle-B round-trip smoke **25/25** (HMAC-signed callback → PAID → CONFIRMED → ledger + entitlement + intent SUCCEEDED; replay no-op; forged hmac recorded; crashed-attempt resume; orphan FAIL; API survives), api **276/276** (28 suites), RLS e2e **5/5**. Remaining: video webhook.
- **Per-student progression — landed 2026-10-17 (`e0ab627`).** New table `student_lesson_unlocks` (43rd) + UNIQUE (tenantId,userId,lessonId) + its own 4-policy RLS set + grants (migration `20261017000001`; totals now **138 policies / 43 tables**); ENTER_ASSIGNMENT/ENTER_EXAM write grants for the acting student inside ONE `$transaction` (`createMany`+`skipDuplicates` → idempotent under retries); progression runs once and the enter response carries the real `unlocked`; student views overlay the grant; `getNextLesson` is tenant-scoped. Live: DB checks **15/15** as `app_user` (direct duplicate → 23505), RLS e2e **5/5**, fresh chain **7/7**, api **229/229**, build **4/4**.
- **Payment funnel — reopened 2026-10-17 (`ee766e2`, audit bundle A).** `POST /orders` accepted nothing (the old check compared `number !== bigint` — always true — and answered 400): pricing is canonicalized by `toBigIntMinor` (`apps/api/src/common/money/minor-units.ts`), and **money leaves the API as JSON strings** (`patchBigIntSerialization()` in `apps/api/src/common/serialization/json.ts`, called from `main.ts`). Idempotency keys **renew in place** on retry (no more P2002), `markFailed` flips only PENDING rows, `markCompleted` stores a stable sorted-key payload; `createPaymentIntent` replays stored responses, finds the prior intent by `(tenantId, idempotencyKey)`, resumes FAILED rows, 409s EXPIRED/CANCELLED; `completePayment` settles the intent to `SUCCEEDED` in the same transaction; the voucher path guards already-paid and marks FAILED only on explicit decline. Live proof: HTTP smoke **23/23** on a fresh PG17 from zero (number/digit-string/mismatch pricing → voucher create → cached replay → FAILED-key retry 400-not-500 → expired-key renew with no second charge; single payment/ledger/entitlement), api **268/268** (28 suites), RLS e2e **5/5**. Bundle B (webhook round trip) and bundle C (refunds) landed 17 Oct — see the bullets above and below; remaining funnel work = bundle D (LMS).
- **Refunds / money-out — landed 2026-10-17 (bundle C, `69063d2` + live-proof fixes `e131b42` + `ab544e3` + `fe0cd41`).** Explicit `refund` action in the policy engine (ADMIN only; teachers keep `payment: ["read"]`) and `POST /payments/:paymentId/refunds` with a mandatory `idempotencyKey` and optional `amountMinor` (defaults to the full remaining amount). `processRefund` **claims the idempotency key before any validation** (raw fingerprint `{paymentId, amountMinor, reason}`) so a replay after a _completed_ refund still replays the stored response; branches: stored response → replay, PENDING → resume, PROCESSING → 409 "outcome unknown", SUCCEEDED → markCompleted + replay, FAILED → markFailed + rethrow. The **only money guards** are the CAS claim `PENDING→PROCESSING` before the provider call and the settle CAS `(PENDING|PROCESSING)→SUCCEEDED` in `applyRefundSettlement` — the API route and the provider-refund webhook share the latter. Settlement is ONE transaction: reversing ledger entries (now linked by `paymentId` — `fe0cd41`), payment `REFUNDED`+`refundedAt`, order `REFUNDED`, **surgical entitlement revoke** via `metadata.orderId` (purchase) and/or `metadata.voucherId` (voucher), then `restoreVoucherRedemption`. Partial refunds keep access. Paymob: `is_refunded/is_voided` classified **before** `success`, `refund()` verifies `response.ok` and `success !== false` (else `REFUND_REJECTED`), multi-shape refund callbacks funnel into `settleRefundFromProvider`. A second paid transaction for an already-settled order raises `SECOND_CHARGE_DETECTED` (severity HIGH) + a visible FAILED webhook — deliberately no auto-settlement. Voucher checkout crash-resume matches on `metadata.intentId` (no double consumption) — `e131b42` moved the resume check before the exhaustion check, and `ab544e3` added the missing built-in `payments` flag (its absence 403'd every non-voucher checkout). Live proof: bundle-C refund smoke **26/26** (full refund → SUCCEEDED → REFUNDED + 4 balanced ledger rows + entitlement REVOKED + outbox + key COMPLETED; replay no-op; refund callback structural no-op; provider rejection retryable; voucher refund restores the code; un-refunded order keeps its entitlement; API survives), api **307/307** (30 suites), RLS e2e **5/5**. Remaining: video webhook; simultaneous-claim race; real Paymob sandbox run (bundle D).
- ✅ **RLS is active on the local demo runtime**: the runtime `DATABASE_URL` points at `app_user` (no SUPERUSER/BYPASSRLS), startup logs `DB runtime role: app_user (superuser=off)`, `PrismaService` reads `DATABASE_URL` only, and async webhook work re-enters the event tenant ALS scope. Evidence: RLS e2e **5/5**, voucher checkout, signed Paymob webhook round trip. The Railway runtime is retired and was never migrated; hosted activation remains pending. **Every query must still carry `tenantId`.**

**Still not true in runtime code (despite this file):**

- **Progression unlock types beyond ENTER_*** (COMPLETE_*/PASS_EXAM/SCORE_THRESHOLD/TIME_ELAPSED, per-student MANUAL) are still future extension points. The locked-lesson payload and assessment-entry paths are now deployed; other content types may still need their own enforcement review.
- **Rate limiting** uses Redis-backed shared counters (`85ffc62`), with an in-memory per-instance fallback during a Redis outage. Forwarded-header client IPs remain best-effort, not an authorization boundary; hostile-proxy tuning remains open.
- **Assignment retakes** are deployed with migration #8; `maxAttempts` is server-enforced and concurrent starts return `201`/`409`. The demo assignment is configured with `maxAttempts=2`.
- **Word-level answer↔review highlighting is not persisted yet.** `AssignmentSubmission` stores only `content`, `score`, and `feedback`; the result review links the student answer and teacher review with an honest aggregate bridge. Real per-word evidence spans require a migration-first change to persist and expose the evaluator's `criteria[].evidence` / `knowledge_gaps`; never simulate highlights.
- **Transactional outbox delivery is Phase 1 and local-only** - `fe56e64` adds migration #9, a tenant-scoped sweep, HMAC transport, retry/backoff, and dead-letter state. It is disabled unless both `OUTBOX_WEBHOOK_URL` and `OUTBOX_WEBHOOK_SECRET` are set, and a local sink proof (5/5) exists. Dead-letter list/retry is an ADMIN-only tenant-scoped API; optional alerting posts a payload-free HMAC notice when both `OUTBOX_ALERT_WEBHOOK_URL` and `OUTBOX_ALERT_WEBHOOK_SECRET` are set. External delivery, external alerting, a dead-letter UI, and reconciliation remain open.
- **Two Bull processors exist** — the tenant-scoped `exam-expiry` delayed worker (`bacce7e`) and the opt-in `outbox-dispatch` sweep (`fe56e64`). There is no live reconciliation worker.
- **Video webhook route is implemented, but not live-verified with Bunny** — `POST /api/video/webhooks/:provider` verifies the raw-body HMAC, resolves the tenant from the callback Host, updates the `Video` row, and writes the outbox event in the same transaction. Bunny has no configured library/key in the demo, so the route is unit-tested but has not received a real provider callback. VdoCipher remains a stub. The current demo uses unlisted YouTube, which does not exercise the Bunny token/watermark pipeline.
- **Payment webhooks work now - including the full round trip** (bundle B, `035a838` + `7ebc124`): HMAC-signed callback → PAID → CONFIRMED → ledger + entitlement + intent SUCCEEDED in ONE transaction; PENDING claims resume; orphan paid events FAIL as `INTENT_NOT_FOUND`; queue rejections cannot crash the API. At the time of bundle B: live smoke **25/25**; api **276/276**. Checkout (`ee766e2`) and refunds (bundle C, `69063d2` + fixes) also landed: live smoke **26/26**. Current suite: **416/416** (46 suites) on the local RLS-activation + video-webhook + teacher-analytics + exam-expiry + Redis-throttler + outbox + dead-letter admin + alerting code; RLS e2e **5/5**. The video webhook route now exists; a real Bunny round trip is still pending.
- Canonical ports: **web :3001, api :3002** (older docs still say `:3000` in places).
- Dual jest configs: run API tests as `jest --config jest.config.js` inside `apps/api`.

**Rules that follow:**

1. P1 isolation core has landed, and the local runtime is **active as `app_user`**. Hosted activation — only if the API is redeployed — means: rotate the DB password by hand → keep all migrations at **11/11** (`migrate resolve --applied` only for pre-baseline histories) → point the runtime `DATABASE_URL` at `app_user` → keep `MIGRATION_DATABASE_URL` out of the runtime → re-run RLS e2e **5/5**. The Railway endpoint is retired.
2. Claims about RLS / flags / outbox / webhooks / progression / funnel & idempotency must cite working code — not intent.
3. Secrets live only in `.env` (gitignored). Never paste credentials into source, logs, or chat.

## Environment Rules (Windows + PowerShell + pnpm ONLY)

- **Never** use `npm`, `head`, `tail`, `grep`, `cat`, `&&`, `||`, `>`, `<`, `|`
- **Use** `;`, `Get-Content`, `Select-String`, `Select-Object`, `>`, `tee`
- Redirect output to file first, then read: `command 2>&1 > out.txt; gc out.txt -TotalCount 50`
- pnpm only: `pnpm install`, `pnpm build`, `pnpm test`, `pnpm dev`
- `pnpm` runs from repo root; `apps/api` scripts run inside `apps/api`

## Architecture Decisions & Why

| Decision                                                        | Reason                                                                                  |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **Modular Monolith first**                                      | Faster to build, easier to extract services later when operationally justified          |
| **Shared DB + `tenant_id` + RLS**                               | Low cost, simple migrations, single source of truth; RLS = last line of defense         |
| **`app_user` role (non-owner, non-superuser)**                  | Prevents `BYPASSRLS`; runtime code cannot bypass isolation                              |
| **`set_config('app.tenant_id', ..., true)` inside transaction** | Transaction-local tenant context; no leakage via connection pooling                     |
| **Host-header tenant resolution**                               | No hardcoded domains; `tenant_domains` table maps domain → `tenant_id`                  |
| **Transactional Outbox**                                        | DB commit + event in same transaction → no lost events                                  |
| **Idempotency keys**                                            | Every financial mutation has unique key → safe retries                                  |
| **Content versioning (planned — not implemented)**             | Publishing currently updates the live row; there is no separate course/lesson/exam version table yet              |
| **Entitlements separate from feature flags**                    | Entitlements = resource access (per-student); Flags = feature toggles (per-tenant/plan) |
| **Config over code for tenant customization**                   | Branding, limits, feature toggles via JSON config; no per-tenant code forks             |
| **Transaction = source of truth**                               | Payment confirmed → ledger + enrollment + outbox in SAME transaction                    |

## Security Rules (Non-Negotiable)

1. **Deny by default** — every endpoint guarded by `AuthorizationGuard` + `RequirePermission`
2. **Fetch by (tenant_id, id)** — never trust client-provided IDs alone
3. **HMAC-verified webhooks** — every provider callback verified before state change
4. **Atomic vouchers** — `codeHash`, `FOR UPDATE`, single redemption per user
5. **HttpOnly Secure cookies** — no `localStorage` for tokens
6. **No secrets in git** — `.env` in `.gitignore`; secrets in Vault/Secret Manager
7. **Never log PII** — structured logs with `tenantId`, `userId`, `requestId` only
8. **Audit every sensitive action** — `payment_audit_logs`, `audit_logs`, `security_events`

## Code Rules

- Shared code → workspace packages under `packages/` (`@lp/design-system`, `@lp/motion`).
- Each package: `package.json` with `"name"`, `"main"`, `"types"`/`"exports"`.
- Each workspace owns its TypeScript config; there is **no root `tsconfig.base.json`**.
- The API path alias `"@/*": ["src/*"]` lives in `apps/api/tsconfig.json`.
- **No `../../../` cross-module imports** — use `@/modules/...` or workspace package imports.
- Prisma models in `apps/api/prisma/schema.prisma`; RLS migration in `prisma/migrations/`.
- Enums in Prisma schema = TypeScript enums (no string unions).

## Commands (PowerShell-safe)

```powershell
# Install deps (repo root)
pnpm install

# Generate Prisma client (from apps/api)
cd apps/api; pnpm exec prisma generate

# Build all (repo root)
pnpm build

# Run API in dev (from apps/api)
cd apps/api; pnpm run dev

# Docker compose (repo root)
docker compose up -d

# Prisma migrate (from apps/api)
cd apps/api; pnpm exec prisma migrate dev --name <name>

# Tests
pnpm --filter web test
pnpm --filter api exec jest --config jest.config.js --runInBand
```

## Working Agreement

- User = high-school student named **Omar** (1 day/week on this project). «صالح حسين / جوكر اللغة العربية» is the **demo teacher persona** of the platform — the user is Omar; never address the user as Salih.
- Work in **small verifiable steps**; commit after each working task
- Explain security-critical code line-by-line when asked
- **Never claim success without `pnpm build` passing and showing output**
- Prefer small PRs over big rewrites

## LMS Core — Verified Behavior

### Progression by entry

- **ENTER_ASSIGNMENT** unlocks the linked exam lesson.
- **ENTER_EXAM** unlocks the next lesson.
- No score-based prerequisite and no pass requirement.
- Only these two unlock types are active. `COMPLETE_*`, `PASS_EXAM`, `SCORE_THRESHOLD`, `TIME_ELAPSED`, and manual unlocks are extension points.
- Grants are server-side, per student, stored in `student_lesson_unlocks`, and protected by `@@unique([tenantId, userId, lessonId])`.
- The frontend never decides lock state and the API never accepts a client-supplied unlocked state.

### Assignment timer and submission

- Default timer: **300 minutes (5 hours)**; configurable per assignment, maximum 10,080 minutes.
- Starting an assignment creates an `AssignmentSubmission` row with status `IN_PROGRESS`, a server-set `startedAt`, and `submittedAt = null`.
- `expiresAt` is derived as `startedAt + timerMinutes`; it is not a stored column.
- The frontend displays only derived remaining time. Refresh/resume returns the same active row.
- Submitting sets `submittedAt` and moves the status to `SUBMITTED` (on time), `LATE` (allowed late), or `REJECTED` (late disallowed); teacher grading writes score + feedback and `GRADED`/`RETURNED`.
- Each attempt is unique by `(assignmentId, studentId, attemptNumber)`; `maxAttempts` is enforced server-side. A student may have one active attempt at a time; a concurrent duplicate start returns `409`.
- In-progress attempts never enter the teacher grading queue, and the student history includes them with `submittedAt: null`.
- **Production uses the attempt model** (migration #8, applied 28 October 2026): unique on `(assignmentId, studentId, attemptNumber)`, `startedAt` is the timer start, and `submittedAt` is nullable while in progress. The production smoke verified attempt 1 → submit → attempt 2 → submit → third start `400` at `maxAttempts=2`; concurrent starts returned `201`/`409`.

### Exam timer and attempt

- Default timer: **70 minutes (4,200 seconds)**.
- `expiresAt` is derived from `startedAt + timerMinutes`; no `expiresAt` column exists on `ExamAttempt`.
- Actual states: `IN_PROGRESS`, `SUBMITTED`, `GRADED`, `TIMED_OUT`, `CANCELLED`.
- The student client auto-submits when the timer reaches zero. The API records a late submission as `TIMED_OUT`. A delayed Bull job (`exam-expiry`, added 18 November 2026) is scheduled from `startExamAttempt`, re-enters the tenant scope, and marks a still-`IN_PROGRESS` attempt `TIMED_OUT` about 5 seconds after `expiresAt`; it is a fallback for an abandoned tab, not a replacement for the client timer. There is no reconciliation worker; the outbox sweep is separate and disabled by default.
- Question types: MCQ, TRUE_FALSE, SHORT_ANSWER, ESSAY, MATCHING.
- Correct answers are never returned in the student exam view.
- On refresh, the timer is recomputed from `startedAt`; the server clock is authoritative.

### Assignment/exam progression rules

- `ENTER_ASSIGNMENT` unlocks the linked exam.
- `ENTER_EXAM` unlocks the next lesson.
- No score or pass requirement is attached to progression.

### Content Unlock Security

- Frontend MUST NOT control unlock state
- Never accept `lockStatus: "UNLOCKED"` from student
- Unlock decisions happen on server:
  - Student Request → Auth → Tenant → Authorization → Enrollment → Entitlement → Business Rule → Transaction → Progression Update → Audit/Event

### Idempotency for Progression

- Progression updates must be idempotent
- Use idempotency keys for unlock operations
- Database constraints prevent duplicate unlocks
- Transaction + database constraints protect against concurrent requests

### Content Unlock Types (Active vs Future)

- **Active now**: ENTER_ASSIGNMENT, ENTER_EXAM
- **Future extension points**: COMPLETE_ASSIGNMENT, COMPLETE_EXAM, PASS_EXAM, SCORE_THRESHOLD, TIME_ELAPSED, MANUAL

## Repo Structure

```text
learning-platform/
├── AGENTS.md                    ← this file
├── README.md                    ← public overview
├── SECURITY.md                  ← vulnerability reporting
├── docs/
│   ├── CURRENT-STATE.md         ← canonical verified snapshot
│   ├── STATUS.md                ← short status dashboard
│   ├── ARCHITECTURE.md          ← current runtime architecture
│   ├── DEPLOY.md                ← Vercel/Railway/RLS runbook
│   ├── SECURITY.md              ← threat model and controls
│   ├── VISUAL_IDENTITY.md       ← design system / Heritage Manuscript
│   ├── COMMAND-CENTER.md        ← student dashboard contract
│   ├── VIDEO_PROTECTION.md      ← video protection spec + limits
│   ├── DEMO.md                  ← demo runbook
│   ├── DEMO-SCRIPT.md           ← honest demo script
│   ├── GOVERNANCE.md            ← ports/branches/commit gates
│   ├── PROJECT_STATE.md         ← Arabic status brief
│   └── AUDIT-2026-10-16.md      ← historical audit (dated snapshot)
├── turbo.json
├── pnpm-workspace.yaml
├── package.json
├── Dockerfile                   ← Railway API build
├── railway.json                 ← DOCKERFILE builder
├── docker-compose.yml           ← local PostgreSQL + Redis
├── apps/
│   ├── api/                     ← NestJS 10 API
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   └── migrations/      ← 11 local migrations
│   │   └── src/modules/         ← 14 domain modules
│   └── web/                     ← Next.js 15 App Router
│       └── app/                 ← 35 pages, student/teacher/public
├── packages/
│   ├── design-system/           ← @lp/design-system tokens
│   └── motion/                  ← @lp/motion tokens
├── docker/postgres/init/        ← local app_user bootstrap
└── scripts/                     ← ports/dev helpers
```

## Key Files to Know

| File                                                                 | Purpose                                                                                                                                                                        |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/api/prisma/schema.prisma`                                      | All Prisma models + enums                                                                                                                                                      |
| `apps/api/prisma/migrations/`                                        | 11 local migrations: baseline `0_init` (42 tables) + `lms_rls` + `auth_cookie_sessions` + `rls_hardening` + `tenant_resolution_fn` + `webhook_raw_payload` + `student_lesson_unlocks` + `assignment_retakes` (#8) + `outbox_delivery` (#9) + `separate_ahmed_gamal` (#10) + `course_catalog_taxonomy` (#11) |
| `apps/api/src/common/prisma/tenant-context.ts`                       | AsyncLocalStorage tenant scope + `applyTenantContext()` for interactive transactions                                                                                           |
| `apps/api/src/modules/tenants/prisma.service.ts`                     | Prisma `$extends` proxy — injects `app.tenant_id` per operation inside a request scope                                                                                         |
| `apps/api/src/modules/tenants/tenant-resolver.middleware.ts`         | Resolves Host → tenant (SECURITY DEFINER fn) and runs the request in the tenant scope                                                                                          |
| `apps/api/test/rls-isolation.e2e-spec.ts`                            | Isolation proof of record — runs with `RLS_ADMIN_URL` + `RLS_APP_URL` (5/5 green live)                                                                                         |
| `apps/api/src/modules/authorization/policy-engine.ts`                | Central `can(user, action, resource)`                                                                                                                                          |
| `apps/api/src/modules/entitlements/entitlements.service.ts`          | Entitlement grants/checks                                                                                                                                                      |
| `apps/api/src/modules/video-protection/services/watermark-engine.ts` | Deterministic watermark positions                                                                                                                                              |
| `apps/api/src/modules/payments/payment-orchestrator.service.ts`      | Order → Intent → Provider → Ledger flow                                                                                                                                        |
| `apps/api/src/modules/courses/exams/expiry/`                          | Delayed Bull `exam-expiry` scheduler/processor; `runWithTenantId()` worker, `TIMED_OUT` CAS update, 6 tests                                                                    |
| `apps/api/src/common/throttler/redis-throttler.storage.ts`           | Redis-backed shared rate-limit counters with atomic INCR/PEXPIRE and per-instance fallback                                                                                      |
| `apps/api/src/common/redis/redis-connection.ts`                      | Shared `REDIS_URL` / `REDIS_HOST` / `REDIS_PORT` parsing for Bull and throttler storage                                                                                        |
| `apps/api/src/modules/outbox/`                                       | Opt-in `outbox-dispatch` sweep, `app_list_active_tenant_ids()` caller, HMAC HTTP transport, retry/dead-letter service, ADMIN-only dead-letter list/retry controller/service, optional payload-free HMAC dead-letter alerter, scheduler/processor, unit specs |
| `apps/api/test/outbox-delivery.e2e-spec.ts`                          | Local HTTP-sink proof - real dispatcher as `app_user`; HMAC/`publishedAt`, 500 retry, 4xx dead-letter, no redelivery, ADMIN list/requeue under RLS, payload-free HMAC alert (5/5) |
| `apps/api/src/modules/analytics/`                                     | Tenant-scoped teacher analytics service/controller; plan-aware history retention                                                                                               |
| `docs/CURRENT-STATE.md`                                              | Canonical current state — release, tests, shipped surface, known gaps                                                                                                          |
| `docs/STATUS.md`                                                     | Short status dashboard and acceptance criteria for open gaps                                                                                                                  |
| `docs/OUTBOX-DELIVERY.md`                                            | Outbox delivery Phase 1 status, tenant directory, sweep, HMAC transport, retry/dead-letter, local-sink proof, external-delivery gap                                          |
| `docs/DEPLOY.md`                                                     | Vercel + local/tunnel deployment, migrations, RLS activation, outbox enablement runbook                                                                                       |
| `docs/AUDIT-2026-10-16.md`                                           | Historical audit (dated snapshot) — use `CURRENT-STATE.md` for current claims                                                                                                 |
| `apps/web/app/lib/dashboard.ts`                                      | Pure dashboard math for `/student` (progress, stats, streak, badges, agenda) — 26 unit tests in `dashboard.test.ts`                                                            |
| `apps/web/app/lib/theme.ts` + `theme-provider.tsx`                   | Theme key/bootstrap + provider/toggle; all light rules live in `apps/web/app/globals.css` under `html[data-theme="light"]`                                                     |
| `apps/web/app/student/components/command-center/widgets.tsx`         | Student Command Center widgets — every number derives from server payloads; no mock/fabricated data                                                                            |
| `apps/web/app/student/courses/[id]/`                                 | Heritage Manuscript curriculum board — real task counts, task chips, progress, direct links                                                                                    |
| `apps/web/app/student/lessons/[id]/`                                 | Lesson workspace — video, exam brief, assignment brief, locked-video prerequisite state                                                                                       |
| `docs/COMMAND-CENTER.md`                                             | Student Command Center spec — data sources, design rules, focus mode, deferred widgets                                                                                         |

---

**Source of truth for all agents.** Update this file when architecture decisions change.

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
