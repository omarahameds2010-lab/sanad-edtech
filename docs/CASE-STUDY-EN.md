# SANAD LMS — Full Case Study (English)

> **Status:** 26 December 2026 (all three test suites re-run 26 December; the rest reflects the 13 December 2026 case-study snapshot). Every number and claim below is taken from the repository and its test runs, not from marketing estimates. The Arabic edition lives in `docs/CASE-STUDY.md`.

---

## 1. Executive summary

SANAD LMS is a multi-tenant learning platform built for Egyptian teachers. One core platform serves many teachers ("tenants"): each teacher gets an independent learning space with their own courses, students, payments, certificates, notifications and analytics — without forking the codebase.

It is not a course website. It is a full learning system:

- A student journey with one clear next step, server-authoritative timers, graded assignments and exams, attempt review and a verifiable certificate.
- A teacher workspace for authoring, publishing, grading, analytics, finance statements and certificate issuance.
- An AI study companion (SANAD) that answers from the teacher's own material with citations.
- Security enforced at the database layer (PostgreSQL Row-Level Security) as well as in code.

---

## 2. Problem and context

### 2.1 The problem

A typical Egyptian teacher runs a course through WhatsApp groups, Facebook pages and recorded YouTube videos. That stack has no way to answer:

- Who is the student, who enrolled, and who paid?
- How do I run a timed exam with a limited number of attempts?
- Where are the grades, the corrections, and the follow-up for each student?
- How do I issue a certificate that a parent or school can verify?

International LMS products are expensive, complex, English-first and not built around the teacher's own brand or the Arabic RTL reading experience.

### 2.2 Users

| Role                 | Needs                                                                  |
| -------------------- | ---------------------------------------------------------------------- |
| **Teacher**          | Own branded space, course authoring, students, payments, certificates  |
| **Student**          | A simple path, video lessons, assignments, exams, results, certificate |
| **Admin / operator** | Tenant isolation, audit trail, dead-letter administration, finance     |

### 2.3 Product principles

1. **One clear next step.** The curriculum always points at the next thing to do.
2. **Progress from real state.** A lesson counts as done only from a watched video, a submitted assignment or a closed exam attempt.
3. **The server owns the clock.** Exam and assignment timers are derived from server timestamps.
4. **Arabic first.** RTL is the default layout, not a translation layer.
5. **No invented numbers.** Every figure in the UI comes from a server payload.

---

## 3. Product surface

### 3.1 Student journey

Dashboard → My courses → Course page (a manuscript-style curriculum board of lectures, units and tasks) → Lesson → Video → Assignment → Exam → Result and review → Next lesson → Completion certificate.

Supporting features:

- Continue-where-you-left-off with saved video position and checkpoints.
- Draft autosave for assignment answers.
- Attempt history and retakes up to the server-enforced maximum.
- Exam result screen with per-question review: what was answered, what was right, and why (explanations, when the exam allows it).
- Notifications (bell) for graded exams, graded assignments, issued certificates and new lessons.
- A WhatsApp "question slip" to send the teacher a question, with the student's number, grade and lesson pre-filled.
- Profile, certificates list, print/PDF certificate page, public verification page `/verify/:code`.

### 3.2 Demo student

The public demo account can explore the platform, but video playback is shielded: pressing play fades in an invitation to create an account («اعمل أكونت وهتشوف كورس مستر صالح مجانًا»), and signup returns to the exact lesson (`?next=` limited to internal paths). This keeps the demo real without giving paid content to a shared public account.

### 3.3 Teacher workspace

Space → Courses → Course builder (sections, lessons of type video / files / assignment / exam / resources) → Publish → Students → Grading queues → Analytics → Certificates → Payments (finance statement) → Settings.

- 5-step lesson wizard with a pre-publish summary.
- Course thumbnail from bundled real covers.
- Re-grading of already graded work, with idempotent progression.
- Certificate issuance per student/course with a unique code, revocation, and a print page.
- Finance statement derived from the double-entry ledger.

### 3.4 Public surface

- Landing pages for the platform and each teacher space (`/teachers/:slug`).
- Cross-tenant course catalog with real counts and facets (`/courses`), quick view, and per-teacher social links.
- Certificate preview and public verification.

### 3.5 SANAD (AI study companion)

- Retrieval-augmented answering over the teacher's own material with citations, evidence cards, branch counts and export of the evidence.
- The LMS is the only gateway: a typed HTTP client, a server-side scope map (branch → source ids), and a knowledge registry that tracks every ingested source.
- Teachers can ingest lessons, assignments, exams and transcripts, list materials and archive them. Students only see shared content plus their own work.
- Graded submissions are indexed in the background so later queries can read the student's own style; grading never waits on the AI service.

---

## 4. Architecture

```
                      ┌──────────────────────────────┐
  Browser (RTL) ────► │ Next.js 15 App Router        │
                      │ apps/web                     │
                      └──────────────┬───────────────┘
                                     │ /api/* proxy
                      ┌──────────────▼───────────────┐
                      │ NestJS 10 API (modular mono) │
                      │ apps/api                     │
                      └───┬───────┬────────┬────────┘
                          │       │        │
             ┌────────────▼─┐ ┌───▼────┐ ┌─▼──────────────┐
             │ PostgreSQL   │ │ Redis  │ │ SANAD RAG      │
             │ + Prisma RLS │ │ + Bull │ │ (FastAPI)      │
             └──────────────┘ └────────┘ └────────────────┘
                          │
             ┌────────────┼──────────────┬───────────────┐
        Cloudflare R2  Bunny/VdoCipher  Paymob / Fawry  Cloudflare Tunnel
```

- **Monorepo:** pnpm workspaces + Turborepo.
- **Web:** Next.js 15 App Router, TypeScript, Arabic-first RTL.
- **API:** NestJS 10 modular monolith, 57 test suites.
- **Database:** PostgreSQL + Prisma ORM.
- **Cache/queue:** Redis + Bull (exam expiry, outbox sweep, shared rate-limit counters).
- **Storage/video:** R2/S3 helpers, Bunny Stream, VdoCipher stub, unlisted YouTube for the current demo.
- **Payments:** Paymob, Fawry, vouchers.
- **AI:** an independent SANAD FastAPI retrieval service, reached only through the API gateway.

---

## 5. Multi-tenancy and data isolation

### 5.1 The decision

Shared database, `tenant_id` on every row, and PostgreSQL **Row-Level Security** with `FORCE ROW LEVEL SECURITY`. The runtime connects as `app_user`: not the table owner, not a superuser, and without `BYPASSRLS`. Even if application code forgets a `tenantId` filter, the database will not return another tenant's rows.

### 5.2 Request lifecycle

1. `TenantResolverMiddleware` reads the Host and resolves it with the `SECURITY DEFINER` function `app_resolve_tenant_by_domain`.
2. The request runs inside an `AsyncLocalStorage` scope that carries `tenantId`.
3. `JwtAuthGuard` verifies the access token and rejects a token whose `tenantId` does not match the host context.
4. `AuthorizationGuard` asks the central `PolicyEngine` (RBAC + entitlements + feature flags) about the endpoint's declared permission.
5. Services query through `PrismaService`, a `$extends` proxy that wraps every model operation in a short transaction: `SELECT set_config('app.tenant_id', $1, true)` then the operation, so RLS sees the right tenant on a pooled connection.
6. Since 12 December 2026, a model query on tenant data **without** a tenant context is refused with a clear error instead of silently running unscoped. Only `Tenant`, `TenantDomain` and `Session` are allowed pre-auth; `TENANT_GUARD_BYPASS=1` is the operator escape hatch.

### 5.3 Tenant selection rules

| Path                      | Rule                                                                                                 |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| Host / custom domain      | `tenant_domains` → tenant (never a hardcoded domain)                                                 |
| Teacher-space link        | `app_resolve_tenant_by_slug`, honoured for STUDENT accounts only                                     |
| Teacher self-registration | Always a brand-new empty tenant through `app_create_tenant_for_teacher`; a `tenantSlug` is rejected  |
| Student registration      | Optional public slug; a phone that already has an account cannot be reused to create a teacher space |
| Login                     | Credentials decide the account; the host or an explicit slug only breaks ties between spaces         |

### 5.4 Data model groups

- **Identity:** Tenant, TenantDomain, TenantConfig, User, Device, Session, SecurityEvent.
- **Learning:** Course, Section, Lesson, Resource, Video, Enrollment, LessonProgress, StudentLessonUnlock.
- **Assessment:** Assignment, AssignmentSubmission, Exam, ExamQuestion, ExamAttempt.
- **Money:** Order, OrderItem, PaymentIntent, Payment, PaymentAttempt, Refund, Voucher, VoucherRedemption, LedgerEntry, Settlement, ReconciliationRun/Item.
- **Platform:** OutboxEvent, WebhookEvent, IdempotencyKey, AuditLog, Certificate, Notification, SanadSource.

---

## 6. Security

### 6.1 Authentication and sessions

- Passwords are hashed with **Argon2id**.
- Login issues a short-lived **access token** (JWT, in memory only) and a **refresh token** in an HttpOnly cookie.
- The refresh token is stored as an **Argon2id hash** (plus a SHA-256 lookup), never in plaintext: a database dump yields no usable session.
- Every login starts a **token family**. Each refresh rotates: the old row is revoked, a successor is created with `replacedById`.
- **Reuse detection:** presenting an already-rotated token means two parties hold the same session. The API revokes the entire family, writes a CRITICAL `SESSION_REUSE_DETECTED` security event, and forces a fresh login. The claim is an atomic guarded `updateMany`, so two concurrent refreshes cannot both win.
- Sessions have an absolute lifetime that rotation never extends.

### 6.2 Authorization

A central policy engine evaluates role permissions, per-student entitlements and feature flags. Roles: ADMIN, TEACHER, STUDENT, PARENT. Every endpoint declares the required action and resource; nothing is "allowed by default".

### 6.3 SQL injection

- All model access goes through Prisma's parameterized query builder. Search uses `contains`, which becomes a bound `ILIKE` value.
- The only two raw call sites use constant SQL with bound parameters (tenant context and the catalog read).
- Search input is capped at 100 characters, stripped of control characters, and has LIKE wildcards (`%`, `_`, `\`) escaped so a search cannot become a full-table scan (a cheap DoS).
- Proof: a live request with `' OR 1=1; DROP TABLE courses; --` returned 200 with zero results and the table intact; before the wildcard fix `%` matched every course, after it matched none.

### 6.4 Least privilege in the database

`app_user` has no superuser and no `BYPASSRLS`, and RLS is forced. It does hold DML grants because the application writes (authoring, submissions), but row visibility is constrained by RLS policies per tenant.

### 6.5 Video and media protection

- Playback tokens are HMAC-SHA256 signed with a short TTL and verified before any stream URL is handed out.
- Tokens are bound to a device fingerprint and a playback session, with watermarks carrying the student identity.
- The demo currently plays unlisted YouTube, which does not exercise the protected provider pipeline end to end.

### 6.6 Payments

- Idempotency keys on every financial mutation.
- Double-entry ledger as the source of truth; refunds use compare-and-set guards.
- Provider webhooks are HMAC-verified over the raw body, deduplicated by event id, and settled inside one transaction (order, payment, entitlement, ledger, outbox).

### 6.7 Tamper-evident audit log

- Every audit entry is HMAC-chained to the previous entry of the same tenant:
  `entryHash = HMAC-SHA256(secret, prevHash + "\n" + canonical(entry))`.
- Appends take a per-tenant PostgreSQL advisory lock inside a transaction, so the chain has a single head.
- Canonicalization uses sorted-key JSON so a JSONB round trip cannot change the hash.
- `GET /api/v1/admin/audit/verify` walks the chain and reports the first mismatching entry (edited, deleted or reordered).
- Limitation, stated honestly: this is tamper-evident, not tamper-proof against an attacker who also controls the server secret.

### 6.8 Other controls

- Redis-backed shared rate limiting with `X-Real-IP` / right-most `X-Forwarded-For` (anti-spoof), configurable limits.
- HMAC-verified video and payment webhooks, raw body preserved.
- Outbox pattern for transactional events, with retries, dead letters and an optional alert webhook.
- HttpOnly Secure cookies; no tokens in localStorage.
- Structured logs without PII.

---

## 7. Interface and visual identity

- **Heritage Manuscript** design language: papyrus paper, ink, emerald green, gold.
- Arabic typography: Amiri for literary/Arabic display, IBM Plex Sans Arabic for UI, Cormorant Garamond for Latin display.
- Dark theme by default, plus a complete Academic Light theme.
- Signature components: the manuscript curriculum board, the dictionary-index edge dock, the folded question slip, the emerald/gold certificate with an engraved frame and seal.
- Motion is restrained and respects `prefers-reduced-motion`.

---

## 8. Assessment, certificates and notifications

- **Exams:** MCQ, true/false, short answer, essay and matching; server timers; attempt limits; a delayed Bull worker expires abandoned attempts; fully objective exams auto-grade on submit while written answers stay in the teacher queue.
- **Assignments:** timers, attempt limits, draft autosave, submission, grading with feedback, AI-assisted evaluation through SANAD.
- **Certificates:** manual issuance by the teacher, automatic issuance on course completion (every published content lesson completed, every published exam passed, every published assignment graded), unique verification code, public verification, revocation, and a print page with an Arabic/English toggle. A partial unique index guarantees one active AUTO certificate per student and course even under a race.
- **Notifications:** written from real events only, always scoped to the JWT user.

---

## 9. Quality and verification

| Item                | Result (26 December 2026)                                                                                                    |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| API tests           | **575/575** across 57 suites (re-run 26 December 2026)                                                                       |
| Web tests           | **362/362** across 28 files (re-run 26 December 2026; 13 December snapshot: 334 across 26 files)                             |
| RAG tests           | **225** pytest (re-run 26 December 2026)                                                                                     |
| Builds              | API and web pass                                                                                        |
| RLS isolation e2e   | 5/5                                                                                                     |
| Outbox delivery e2e | 5/5                                                                                                     |
| Live proofs         | Login/refresh, voucher checkout, signed Paymob webhook, notifications read/write, automatic certificate |

The tests are behavioural: in-memory Prisma fakes for unit tests, real modules, and e2e against a real PostgreSQL instance connected as `app_user`.

---

## 10. Operations and deployment

- Docker Compose for PostgreSQL and Redis; PowerShell scripts for start/stop/smoke/backup/reset/seed.
- A watchdog keeps Docker, the API and the Cloudflare quick tunnel alive; when the tunnel URL changes, the fallback baked into the web build is synced and pushed.
- Vercel hosts the web app; the API currently runs on the laptop behind the tunnel.
- Supabase is prepared as a standby database: all migrations applied, data copied 1:1 and verified. The runtime was tested on it and deliberately returned to the local database because the session pooler's latency (2-7 s per request) and stuck transactions made the live experience unstable until the API can be hosted next to the database.
- Backups are written to a gitignored `backups/` folder and restore-tested.

---

## 11. Difficult decisions and trade-offs

1. **RLS vs. connection pooling.** `set_config(..., true)` is transaction-local, which is safe under PgBouncer but forces every query into a short transaction (four round trips). That is fine locally and costly over the internet.
2. **Self-service teacher signup.** A new teacher must never land inside another teacher's space, so registration always creates an independent empty tenant through a narrow SECURITY DEFINER function instead of letting the app insert tenants directly.
3. **Remote database cutover is not just a URL.** Latency, pooling and transaction semantics change together; the honest outcome was to revert the runtime and keep Supabase as a verified standby.
4. **Demo account.** A public account must not unlock paid content: the lesson is visible, playback is gated, and signup returns to the same spot.
5. **Automatic certificates.** The first live run produced two certificates from a race; the fix was a database-level partial unique index, not a retry in application code.

---

## 12. Lessons learned

- **Isolation is layered:** RLS in the database, a Prisma extension, and service checks. Any single layer can be forgotten.
- **Security work needs live proof:** the wildcard search vulnerability and the certificate race were both found by running the real thing, not by reading code.
- **Honest state beats optimistic docs:** the tunnel fallback, the Supabase test and the demo data are documented with what actually happened.
- **Behavioural tests over mock tests:** most real defects appeared only with the real database, the real browser or concurrent requests.

---

## 13. Current state and roadmap

**Working today:** the local platform and the Vercel web app, payments, certificates, notifications, RLS, the audit hash chain, the SANAD RAG console, the WhatsApp question slip and the demo funnel.

**Next:**

- A stable hosted API (today it runs on the laptop behind a quick tunnel).
- Cloudflare WAF rules in front of the public search API (documented in `docs/DEPLOY.md`).
- Device management UI and a two-device cap, plus signed URLs for non-video files (video is already signed).
- Parent portal, external notifications, and performance work.
- A scheduled audit-chain verification job.

---

## 14. Glossary

| Term            | Meaning                                                                        |
| --------------- | ------------------------------------------------------------------------------ |
| Tenant          | One teacher's independent space on the shared platform                         |
| RLS             | PostgreSQL Row-Level Security: row visibility enforced by the database         |
| Entitlement     | A student's right to one specific resource (course, lesson)                    |
| Feature flag    | A per-tenant switch for product capabilities                                   |
| Outbox          | Events written in the same transaction as the business change, delivered later |
| Dead letter     | An event that exhausted its retries and waits for an admin                     |
| Idempotency key | A client key that makes a retried financial request safe                       |
| SANAD           | The AI study companion, an independent retrieval service                       |

---

_Built from the actual repository: `AGENTS.md`, `docs/CURRENT-STATE.md`, `docs/DEPLOY.md`, `docs/TEACHER-FINANCE.md`, `docs/SANAD-MICROSERVICE.md` and the test suites._
