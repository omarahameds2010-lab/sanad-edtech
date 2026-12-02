# Teacher Finance & Statements — Phase 0 inspection report

**Date:** 2 December 2026  
**Scope:** inspection only. No payment-path, ledger, RLS, schema, or UI change was made in this pass.  
**Primary sources:** `docs/teacher-finance-design-direction (1).md`, `docs/teacher-finance-architecture (1).md`, `apps/api/prisma/schema.prisma`, `apps/api/src/modules/payments/`, `apps/api/prisma/migrations/`, `apps/api/src/modules/authorization/`, `apps/api/src/modules/tenants/`, `apps/web/app/teacher/payments/`, `docs/CURRENT-STATE.md`, `docs/SECURITY.md`.

## Runtime first

- Local API `:3002` restored and verified: `GET /api/health` → **200**, `database: up`.
- Local web `:3001` restored on a clean production build and verified: `/`, `/login`, `/signup` → **200**.
- PostgreSQL and Redis containers are healthy.
- A real temporary-student smoke passed: `POST /api/auth/register` **201**, `POST /api/auth/login` **200**, `GET /api/users/me` **200**; temporary rows/sessions/tenant were removed.
- A real temporary-teacher smoke passed: `POST /api/auth/register role=TEACHER` **201**, `POST /api/auth/login` **200**, `GET /api/users/me` **200**; temporary rows/sessions/tenant were removed. The current `/api/users/me` response does not expose `tenantId`, so teacher-tenant independence should be verified through a narrow DB check or a dedicated finance query, not inferred from this endpoint.
- Existing test evidence before this doc-only pass: API **445/445**, web **204/204**, root build **4/4**. The web `.next` cache was rebuilt after a concurrent `next dev` + `next build` collision; no source change was needed.

## Verified current state

### Multi-tenancy and authorization

- Shared PostgreSQL + `tenant_id`; `app_user` is non-owner, `rolsuper=false`, `rolbypassrls=false`.
- Local database has **12/12** applied migrations, **138** public RLS policies, **43** `FORCE ROW LEVEL SECURITY` tables.
- Tenant context uses `set_config('app.tenant_id', ..., true)` inside transactions; verified JWT `tenantId` is authoritative and host does not override it.
- `UserRole` is `STUDENT`, `TEACHER`, `ADMIN`, `PARENT`, `SUPER_ADMIN` (`apps/api/prisma/schema.prisma`). There is no `CENTER_ADMIN`, `PLATFORM_AUDITOR`, `ACCOUNTANT_DELEGATE`, `FINANCE`, or `CENTER` model yet.
- `PaymentsController.listOrders` filters `tenantId = req.tenantId` **and** `userId = req.user.sub` (`apps/api/src/modules/payments/controllers/payments.controller.ts`). A teacher is not given tenant-wide ledger or incoming-payment scoping there.

### Existing payment and ledger model

- Money is `BIGINT` minor units (`amountMinor`, `totalMinor`, `subtotalMinor`, `grossAmountMinor`, etc.); app money math uses `bigint`/string at API boundaries; no commission rate snapshot exists.
- `Order`, `PaymentIntent`, `Payment`, `PaymentAttempt`, `Refund`, `Voucher`, `VoucherRedemption`, `ReconciliationRun`, `ReconciliationItem`, `Settlement`, `SettlementItem`, `PaymentAuditLog`, and `OutboxEvent` tables exist.
- `Order.userId` is the purchasing user; there is no explicit teacher/center `party_id`. `Course.teacherId` identifies course ownership separately.
- `LedgerEntry` has `tenantId`, optional `paymentId`, `orderId`, `refundId`, `accountCode`, `DEBIT/CREDIT`, `amountMinor`, `currency`, `reference`, `metadata`, `createdAt`. It has **no** `ledger_transactions` table, `transaction_id`, `party_id`, `direction`, `available_at`, `rate_bps`, `agreement_id`, `occurred_at`, or per-transaction balance constraint.
- `LedgerService.recordPayment` writes **two entries**: `PLATFORM_RECEIVABLE DEBIT` and `CUSTOMER_CLEARING CREDIT`. It does **not** write teacher payable or platform commission.
- `LedgerService.recordRefund` writes `PLATFORM_RECEIVABLE CREDIT` and `CUSTOMER_CLEARING DEBIT`. It does not reverse teacher payable or commission.
- `LedgerService.recordSettlement` exists but is **not called**. `Settlement` tables exist but no settlement service/read model is wired. `LedgerService.validateLedgerInvariants` checks per-account balance over selected entries, **not** `SUM(debits)=SUM(credits)` per transaction; there is no DB trigger.
- RLS makes `ledger_entries` append-only (`SELECT` + `INSERT`, no update/delete policy); `settlement_items` is append-only; `settlements` itself is mutable.
- `PaymentAuditLog` exists; no `finance_audit_log`. `ReconciliationRun`/`ReconciliationItem` exist; no reconciliation worker is proven. No real Paymob/Fawry sandbox charge/refund round trip is claimed.
- No `finance_agreements`, `ledger_transactions`, `statement_periods`, `statement_snapshots`, `statement_disputes`, `export_jobs`, `payouts`, `finance_audit_log`, or `analytics_daily_rollups` model exists. Existing `Settlement` only partially overlaps payouts; it has no `approved/sent/confirmed/reversed` workflow.
- No commission/fee logic exists (`rate_bps`, `platformFeeMinor`, `fee_policy`, `gateway fees`, `teacher share` are not implemented). `Settlement.platformFeeMinor` exists but is not populated by payment capture. Voucher payments must remain commission-0 unless explicitly decided.
- Current `/teacher/payments` is a teacher-owned **orders** screen, not a teacher-income ledger. It derives totals in JS and uses `Number(totalMinor)`, which conflicts with TFS money rules. No finance UI module exists.

## Conflicts with the brief

1. The brief says reuse existing ledger and map accounts; current ledger has no party payable + commission capture. It cannot satisfy TFS commission invariants without an add-only change.
2. The brief says per-transaction `SUM(debits)=SUM(credits)`; current `ledger_entries` has no transaction grouping or DB enforcement.
3. The brief says append-only `ledger_transactions` + `ledger_entries`, `INSERT/SELECT` only; current `ledger_entries` has append-only RLS, but no `ledger_transactions`.
4. The brief says teacher share/10% commission; current capture records only platform receivable/customer clearing. **No silent implementation:** requires ADR + explicit approval and behind a flag.
5. The brief says `BullMQ`; actual stack is **Bull**.
6. The brief says tenant bound to host; current verified JWT `tenantId` is authoritative, with optional explicit `tenantSlug` for selection/tie-breaking.
7. The brief says center-admin and platform auditor roles; these are not implemented.
8. The brief says payout `payouts` table; current `Settlement` only partially maps it.
9. The brief says exports async + no new dependencies without ADR; no PDF/XLSX library should be added.
10. Current `/teacher/payments` is not TFS and must not be presented as a trustworthy teacher statement.
11. No separate **witness** document was found in `docs/`. Witness/evidence requirements in the two TFS documents and `docs/SECURITY.md` are evidence requirements, not an implemented witness registry. See `docs/SECURITY.md` appendix L and `docs/CURRENT-STATE.md` verification-evidence sections. No new witness feature should be inferred.

## Proposed minimal plan (not approved for implementation yet)

**Phase A minimum, after ADRs:**

1. **ADR first:** mapping to existing ledger vs add-only `ledger_transactions`; exact `party_id` scoping; commission rate/snapshot; gateway fee policy; refund window; refund after payout; voucher/commission treatment; payout mechanism; `Settlement` vs `payouts` mapping; export library; hosted stable environment; no payment-path change without approval.
2. Reuse `tenant_id`, `app_user`, `FORCE RLS`, `applyTenantContext`, `runWithTenantId`, and `PaymentOrchestrator`; do not replace payment/auth/progression.
3. If approved, add-only schema for missing finance tables; no destructive migration; RLS + party scoping tests as `app_user`.
4. If approved, commission at capture in the same transaction as payment + entitlement + outbox; snapshot `rate_bps`; refund reverses proportionally at original rate; no floats.
5. Build read-only teacher finance read model first: overview + transaction list + drill-down + real `as_of`, before any sealing/payout/export.
6. Keep current `/teacher/payments` order list separate from TFS; do not claim it is ledger truth. Fix BigInt string math only if that screen is retained.
7. Reuse `PaymentAuditLog`; add finance audit only if approved.
8. Reconciliation: three-way match; manual gateway CSV first; no claim that `ReconciliationRun` already runs.
9. Phase B only after first settlement: sealed immutable snapshots, content hash, verification, disputes, payouts, audit. Phase C only after Phase B gates.

## Witness / evidence register

A real verifiable statement needs at least: source `payment_id`/`order_id`/`refund_id`, ledger entries, provider transaction id, `tenant_id`, `party_id`, capture/refund timestamps, `available_at`, `currency`, gross/commission/net, `rate_bps`, agreement version, payout reference, `content_sha256`, `as_of`, `sealed_by`, and `sealed_at`. Personal data in witness/evidence exports must be minimized; no tokens, secrets, raw card data, or signed URLs in logs. No fake witness is acceptable.

## Verification run in this pass

- `pnpm --filter web test` → **204/204**
- `pnpm --filter api exec jest --config jest.config.js --runInBand` → **445/445**
- `pnpm build` → **4/4**
- web-only `pnpm --filter web build` → **28/28** after cleaning `.next`
- local API `/api/health` → **200**, database up
- local web `/`, `/login`, `/signup` → **200**
- temp student/teacher register/login/me smoke → passed; temp artifacts removed
- local DB `app_user` `rolsuper=false`, `rolbypassrls=false`; `FORCE RLS` **43** tables; **138** policies; **12/12** migrations
- no source files changed in Phase 0; only TFS doc corrections (companion names, Bull not BullMQ, actual auth stack note) and this report.

## Known limitations

- `teacherTenantSeparate` was not exposed by `/api/users/me` in the smoke; independent teacher tenant creation is implemented in `AuthService.register`, but Phase A finance must re-verify party scoping directly.
- No TFS API exists; proposed `/finance/*` endpoints are not implemented.
- No commission, statements, exports, disputes, payouts, sealed snapshots, or finance UI are claimed.
- No real provider sandbox charge/refund, stable hosted API, stable domain, or Supabase cutover is claimed.
- No new dependency was added.
