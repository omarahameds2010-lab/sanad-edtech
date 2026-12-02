# Teacher Finance & Statements — Architecture Brief

**Working title:** Teacher Finance & Statements (TFS)
**Status:** Draft v0.1 — 22 November 2026
**Owner:** Omar
**Audience:** Omar, and coding agents (OpenCode or similar) that will implement it
**Companion file:** `teacher-finance-design-direction (1).md`

> This document is a brief, not a verdict on the existing code. Every statement under "Current State" comes from Omar's own report and **must be verified by repository inspection before anything is built**. Where this brief and the real repository disagree, the repository wins and the brief gets corrected.

---

## 0. Agent operating contract (read first)

1. **Inspect before you build.** First action is repository inspection, not implementation. Read the README, docs, schema, existing ledger, payments, entitlements, webhook, outbox, RLS, and auth code. Report your understanding before planning.
2. **Preserve existing architecture.** This module is built **on top of** the existing ledger and payment flow. It does not replace, rename, or restructure them. Migrations are **add-only** unless Omar approves otherwise.
3. **Do not invent APIs, data, or capabilities.** No fake data presented as real. No fake functionality. Mock data only in clearly labeled development contexts.
4. **No unrequested dependencies.** PDF and Excel libraries are listed in §11 as *candidates* and need an ADR and approval before install.
5. **No silent scope expansion.** Anything outside §4 "In scope" is out of scope.
6. **Stop and report** (do not guess) when: the existing ledger cannot satisfy an invariant in §7; a gateway capability this brief assumes does not exist; a change would touch the payment webhook path without an approved ADR; RLS behavior cannot be verified as the non-owner `app_user` role; or required credentials are unavailable.
7. Money is never a float. See §7.4.

---

## 1. Mission

Make the platform the **official, auditable source of truth for each teacher's (and center's) finances**: not "money passes through and lands in the teacher's account", but a live statement and inventory the teacher can read, export (PDF, Excel, CSV), question, and analyze — with every number traceable to a ledger entry.

## 2. Product decision this implements

- The platform takes **10% commission on every student subscription**, for **both** term and monthly subscriptions. (Earlier consideration of 10% term / 5% monthly was dropped.)
- Teachers and centers have an in-platform **statement and inventory ("كشف حساب وجرد")** showing collected, commission, refunds, pending, available, and paid-out amounts.
- Exports: **PDF** (official monthly statement), **Excel** (analysis), **CSV** (raw movements).
- Analytics for the teacher on their own revenue and students.
- Pilot context (unconfirmed): around 4 teachers and 1 educational center may start next month (December 2026). Nothing here assumes they will.

## 3. Current State (reported by Omar — VERIFY)

| Area | Reported state | Verification needed |
|---|---|---|
| Multi-tenancy | Isolation works locally with a non-owner `app_user`; 138 RLS policies on 43 tables | Confirm FORCE RLS, confirm which tables carry `tenant_id`, confirm party-level (teacher) scoping |
| Auth | JWT + refresh rotation + CSRF; verified `tenantId` is authoritative, not merely Host; optional `tenantSlug` only breaks ties for explicit selection | Identify role model (teacher, center admin, platform admin); no center-admin role exists yet |
| Payments | Paymob/Fawry webhooks, vouchers, refunds, idempotency, ledger, entitlements — built; **real sandbox charge/refund not yet done** | Read actual ledger schema; determine whether it is double-entry; find where (if anywhere) commission is computed today |
| Outbox | Phase 1 local only (sweep, HMAC, retry, dead-letter) | Decide whether finance events publish through it |
| Infra | API still on a laptop behind a temporary tunnel; stable hosting not yet in place | Do not build anything that depends on stable URLs until hosting exists |
| Stack | NestJS 10, Prisma 5, PostgreSQL, Redis, Bull (not BullMQ) | Confirm module layout against `apps/api/package.json` and `docs/CURRENT-STATE.md` |

Gateway reports (Paymob/Fawry settlement files) and payout capabilities are **unknown** — see §18.

## 4. Scope

### In scope — Phase A (needed before real students pay)
- Commission computation recorded **in the ledger at capture time**, with the rate snapshotted on the transaction.
- Per-teacher read models: overview, transaction list (statement), balances by state.
- Exports: CSV, Excel, basic PDF from live data (clearly marked as "not sealed").
- RLS and role tests for all of the above.

### In scope — Phase B (after the first settlement cycle)
- Period closing and **sealed statements** (immutable snapshot + content hash).
- Reconciliation (gateway ⇄ ledger ⇄ statement).
- Statement disputes ("objection on a line").
- Payout workflow and payout records.
- Finance audit log.

### In scope — Phase C
- Analytics rollups and charts, center-level view, accountant delegate access, notifications, deterministic insights, forecast (labeled estimate).

### Non-goals (explicit)
- **Not a tax invoice.** A statement is not a legal tax document. Invoicing for the platform's commission needs an accountant's input.
- No editing or deleting ledger entries, ever. Corrections are new entries.
- No new payment gateway integrations in this module.
- No LLM in any money calculation. Insights are deterministic rules first. (If AI explanation is added later: "AI suggests, the teacher decides", evidence shown, no invented figures.)
- No change to course progression, entitlements logic, or auth.
- No multi-currency in v1. EGP only; the schema stores a currency code so it is not a rewrite later.
- No real-time bank payouts automation in v1; payouts may be executed manually and **recorded** here.

## 5. Principles

1. **Ledger is the single source of truth.** Every displayed figure derives from ledger entries, never from a separate counter.
2. **Append-only.** No UPDATE/DELETE on entries; reversals and adjustments are new entries.
3. **Snapshot the rate.** Each captured payment stores the commission rate and agreement version it was computed under. A refund reverses at the original rate, not today's.
4. **Sealed means sealed.** A sealed statement is rendered from its stored snapshot, never recomputed from live data.
5. **Every number explains itself.** Any figure can be drilled down to the entries that produced it.
6. **Estimates are labeled.** Pending, forecast, and delayed data are marked as such.
7. **Isolation by default.** Tenant and party scoping enforced in the database (RLS), not only in code.
8. **Least data.** Student personal data (including minors') is minimized in exports.
9. **Idempotent everywhere.** Webhooks, exports, closes, payouts.
10. **Boring and verifiable beats clever.**

## 6. Vocabulary

| Term | Meaning |
|---|---|
| Tenant | A teacher's or center's isolated space on the platform |
| Party | The financial owner of a balance: a teacher or a center |
| Subscription | A student's paid access: `term` or `monthly` |
| Capture | A confirmed successful payment |
| Commission | Platform share: `rate_bps / 10_000` of the amount paid |
| Teacher share | Amount paid minus commission |
| Refund window | Days after capture during which funds are "pending" (value is a decision, §18) |
| Pending / Available / Paid out | Balance states (§7.3) |
| Period | A calendar month per party |
| Sealed statement | Immutable snapshot of a closed period with a content hash |
| Settlement / Payout | Transfer of available balance to the party |

## 7. Money model

### 7.1 Accounts (logical)
- `gateway_clearing` — money the gateway holds for us (asset)
- `party_payable:{party_id}` — owed to a teacher/center (liability)
- `platform_commission_revenue` — commission earned (revenue)
- `gateway_fees_expense` — gateway fees (expense)
- `payouts_clearing` — payouts sent but not yet confirmed (asset/clearing)

If the existing ledger already models these differently, **map to it; do not duplicate.** The invariants below are what matters, not the account names.

### 7.2 Worked example (all amounts in minor units: piastres)
Student pays **800.00 EGP** = `80000`. Rate 10% = `1000` bps.

`PAYMENT_CAPTURED`
| Account | Dr | Cr |
|---|---|---|
| gateway_clearing | 80000 | |
| party_payable (teacher) | | 72000 |
| platform_commission_revenue | | 8000 |

`REFUND_ISSUED` (full refund, same rate as the original capture)
| Account | Dr | Cr |
|---|---|---|
| party_payable (teacher) | 72000 | |
| platform_commission_revenue | 8000 | |
| gateway_clearing | | 80000 |

`PAYOUT_SENT` (teacher is paid 720.00)
| Account | Dr | Cr |
|---|---|---|
| party_payable (teacher) | 72000 | |
| payouts_clearing | | 72000 |

then `PAYOUT_CONFIRMED` moves `payouts_clearing` against the bank/gateway account.

### 7.3 Balance states
- **Pending:** teacher-share entries where `available_at > now()`.
- **Available:** `available_at <= now()` and not yet paid out.
- **Paid out:** reduced by payout transactions.
- Derive state at read time from `available_at` on the entry (`captured_at + refund_window`). No scheduled job needed to "mature" funds, so nothing drifts. Statements snapshot the result at close.
- A refund after payout can make a party's balance **negative**. Policy for that (carry forward vs. recover) is a decision in §18. Never hide it.

### 7.4 Rules
- Amounts are `BIGINT` minor units plus `currency` (`'EGP'`). No floats, no `NUMERIC` arithmetic in app code, no JS `number` for money math beyond safe integers; use integer math (or a decimal lib if approved).
- `commission = round_half_up(gross * rate_bps / 10000)`; `teacher_share = gross − commission`. The two always sum exactly to `gross`.
- Gateway fee handling is a configured `fee_policy` on the agreement: `platform_absorbs`, `party_bears`, or `shared`. **Default is a pending decision (§18).** Do not hard-code it.
- Refund of a partial amount reverses commission proportionally with the same rounding rule; the sum of partial refunds can never exceed the original.
- **Refund before capture confirmation:** do not create ledger entries. Park the refund event as `pending_capture`; apply it when the capture confirms; alert if it stays parked beyond a threshold.
- **Duplicate webhook:** one ledger transaction per `(tenant_id, idempotency_key)`, enforced by a unique constraint, safe under concurrency.

### 7.5 Database-enforced invariants
- Per transaction: `SUM(debits) = SUM(credits)` (constraint trigger or deferred check).
- `ledger_entries` and `ledger_transactions`: the app role has `INSERT` and `SELECT` only.
- Entry amounts are positive; direction is explicit.
- Foreign keys from every entry to its transaction, account, tenant.

## 8. Data model (new, add-only — adapt names to existing conventions)

> Reuse existing ledger tables if they satisfy §7.4–7.5. Add only what is missing. Every table has `tenant_id` and **FORCE ROW LEVEL SECURITY**.

| Table | Purpose | Key columns |
|---|---|---|
| `finance_agreements` | Versioned commercial terms per party | `party_id`, `rate_bps` (default 1000), `fee_policy`, `refund_window_days`, `effective_from`, `effective_to`, `version`, `created_by` |
| `ledger_transactions` | Groups entries (if not present) | `type`, `idempotency_key`, `source_type`, `source_id`, `occurred_at`, `agreement_id`, `rate_bps`, `metadata` |
| `ledger_entries` | Immutable lines (if not present) | `transaction_id`, `account`, `party_id`, `direction`, `amount_minor`, `currency`, `available_at` |
| `statement_periods` | One per party per month | `party_id`, `period_start`, `period_end`, `status` (`open`/`closing`/`sealed`/`amended`), `opening_minor`, `closing_minor`, `sealed_at`, `sealed_by` |
| `statement_snapshots` | The frozen statement | `period_id`, `version`, `totals` (JSON), `lines_storage_key`, `content_sha256`, `generated_at` |
| `payouts` | Payout lifecycle | `party_id`, `amount_minor`, `status` (`requested`/`approved`/`sent`/`confirmed`/`failed`/`reversed`), `method`, `external_ref`, `scheduled_for` |
| `reconciliation_runs` / `reconciliation_items` | Three-way matching | `run_at`, `source`, `status`, `matched/unmatched/mismatch/duplicate`, refs |
| `statement_disputes` | Objections on a line | `statement_id`, `ledger_entry_id?`, `reason`, `status`, thread |
| `export_jobs` | Async exports | `requested_by`, `type`, `params_hash`, `status`, `storage_key`, `expires_at`, `row_count` |
| `finance_audit_log` | Append-only audit | `actor`, `action`, `target`, `before/after`, `ip`, `at` |
| `analytics_daily_rollups` | Derived metrics | `party_id`, `date`, metric columns — rebuildable from the ledger |

Indexes: `(tenant_id, party_id, occurred_at)` on entries; `(tenant_id, idempotency_key)` unique on transactions.

## 9. Statement lifecycle and period closing

States: `open → closing → sealed`, plus `amended` when a sealed period later needs a correction.

1. **Open:** live view; clearly marked "not final".
2. **Closing** (idempotent job, runs after month end + grace): lock the period, compute totals from entries, run reconciliation, write the snapshot.
3. **Sealed:** snapshot stored; `content_sha256` recorded; statement PDF/Excel render **from the snapshot**. A closed period accepts no new entries; late events post to the **current open period** as adjustments referencing the original entry.
4. **Amended:** never overwrites. A new snapshot version links to the previous one and shows what changed and why.

Closing must be re-runnable with the same result (determinism test in §16).

## 10. Reconciliation

Three-way match, scheduled and on demand:

1. **Gateway report** (Paymob/Fawry settlement/transaction data) ⇄ **ledger captures/refunds**
2. **Ledger** ⇄ **statement snapshot** totals
3. **Payouts** ⇄ **bank/gateway confirmations**

Item statuses: `matched`, `missing_in_ledger`, `missing_at_gateway`, `amount_mismatch`, `duplicate`, `timing_difference`. Each non-matched item has an owner, a resolution action, and an audit entry. A period cannot be sealed with unresolved `amount_mismatch` or `missing_in_ledger` items unless a platform admin overrides with a recorded reason.

If the gateway does not provide an API or report that supports this, reconciliation starts as a **manual import of the gateway's settlement file** (CSV/Excel) — do not assume an API.

## 11. Exports

Async via the existing Redis/Bull stack; never generated inside the request.

| Format | Content | Notes |
|---|---|---|
| **PDF** | Official monthly statement: party, period, opening/closing balance, totals by state, movement table, seal block (hash short code, QR to verification page), page numbers | Rendered from the **snapshot** when sealed; otherwise watermarked "Not final". Must be legible in grayscale (meaning never carried by color alone) |
| **Excel** | Sheets: `Summary`, `Transactions`, `Refunds`, `Payouts`, `Definitions` | Numeric cells with currency format; totals as `SUM` formulas so the file is auditable; sheet direction follows locale; frozen header row |
| **CSV** | Raw movements | UTF-8 **with BOM** (so Excel reads Arabic), ISO-8601 dates, dot decimal, one amount column per meaning |

Candidate technology (needs ADR + approval before adding dependencies):
- **PDF:** render an HTML/CSS template in headless Chromium inside a worker. Chosen for correct Arabic shaping, bidi, and embedded fonts. Libraries that need manual glyph shaping are a risk for Arabic and should be avoided.
- **Excel:** a Node library that supports RTL sheet view, formulas, and number formats.

Security: private storage, tenant-prefixed keys, **short-lived signed URLs** (minutes), every export written to the audit log, per-user rate limits, size/row caps with a clear message. **Spreadsheet formula injection:** text cells beginning with `=`, `+`, `-`, `@`, tab, or CR are neutralized (numeric cells are untouched).

## 12. Analytics (metric definitions — each has name, definition, unit, timeframe, source)

| Metric | Definition | Source |
|---|---|---|
| Gross collected | Sum of captured payments in the period | Ledger captures |
| Refunds | Sum of refund transactions dated in the period | Ledger refunds |
| Commission | Platform share on captures minus commission reversed on refunds | Ledger |
| Net to party | Gross − refunds − commission − (fees if `party_bears`) | Ledger |
| Pending / Available / Paid out | See §7.3, at a stated timestamp | Ledger |
| Active paying students | Distinct students with ≥ 1 capture in the period not fully refunded | Ledger + subscriptions |
| New vs. renewing | New = student's first-ever capture to this party; otherwise renewing | Ledger |
| Renewal rate | Of students whose subscription ended in the prior period, share who paid again within a grace window *(grace window is a decision, §18)* | Subscriptions + ledger |
| Refund rate | Refund amount ÷ gross collected in the period (also offer cohort view) | Ledger |
| ARPU | Gross ÷ active paying students | Derived |
| Term / monthly mix | Share of captures by subscription type | Ledger metadata |
| Payout lag | Days from availability to payout confirmation | Payouts |

Rules: computed from the ledger (via rollups that are rebuildable), never from a separate counter; anything estimated or delayed carries a visible `estimated` / `as_of` flag; missing data is shown as missing, not zero.

## 13. API surface (REST, versioned; confirm against existing conventions)

| Endpoint | Roles | Purpose |
|---|---|---|
| `GET /finance/overview?period=` | teacher, center_admin | Balances by state, totals, next payout |
| `GET /finance/transactions` | teacher, center_admin | Paginated statement lines with filters |
| `GET /finance/transactions/:id` | same | Entry detail and derivation (drill-down) |
| `GET /finance/statements` | same | List periods and seal state |
| `GET /finance/statements/:id` | same | Snapshot totals |
| `POST /finance/exports` | same | Create export job (`pdf`/`xlsx`/`csv`) |
| `GET /finance/exports/:id` | same | Status and signed URL |
| `POST /finance/statements/:id/disputes` | teacher, center_admin | Object to a line |
| `GET /finance/analytics/*` | same | Metric series with `as_of` |
| `GET /finance/center/teachers` | center_admin | Per-teacher aggregates |
| `POST /admin/finance/periods/:id/close` | platform_admin | Close and seal (idempotent) |
| `POST /admin/finance/payouts` and transitions | platform_admin | Payout workflow |
| `GET/POST /admin/finance/reconciliation/*` | platform_admin, auditor (read) | Runs and items |
| `GET /verify/statement/:code` | public | Shows hash match and totals only, no personal data |

All list endpoints are cursor-paginated. Every response that carries money includes `currency` and `as_of`.

## 14. Authorization and privacy

- **Roles:** `teacher` (own party), `center_admin` (center and its teachers — scope of teacher-level detail is a decision, §18), `platform_admin`, `platform_auditor` (read-only), optional time-limited `accountant_delegate` (read-only link, Phase C).
- **RLS:** tenant scoping plus party scoping, `FORCE ROW LEVEL SECURITY`, verified under the non-owner `app_user` role. An automated check should fail CI if any table with `tenant_id` lacks RLS.
- **Student data:** teachers see their own students. Center-level and delegate exports default to **pseudonymized** student identifiers. Many students are minors: collect and export the minimum. Confirm obligations under Egypt's Personal Data Protection Law (Law 151/2020) with qualified counsel.
- **Audit:** every export, close, payout transition, dispute action, and manual adjustment is logged.
- No secrets, signed URLs, or tokens in logs.

## 15. Reliability and invariants

Nightly invariant job (alert on failure):
1. Every transaction balances (Dr = Cr).
2. Each party's balance equals the sum of its entries.
3. Every captured payment has exactly one capture transaction.
4. Every sealed snapshot's totals equal the ledger for that period.
5. No payment in `captured` status without a ledger transaction.
6. Parked refunds older than the threshold are surfaced.

UI shows data freshness ("as of …") and the count of payments awaiting gateway confirmation.

## 16. Testing strategy (mandatory)

- **RLS isolation as `app_user`:** cross-tenant, cross-party, role escalation, export access.
- **Ledger property tests:** random sequences of capture/refund/payout never break invariants; no float drift; commission + share = gross for many amounts and rates.
- **Concurrency:** same webhook delivered in parallel; refund before capture; payout and refund racing.
- **Golden statements:** fixed fixtures produce byte-stable snapshot data and totals (golden testing).
- **Determinism:** closing the same period twice yields the same snapshot hash.
- **Exports:** Arabic names, long text, large amounts, negative balances; open the Excel and CSV in Excel and verify; visually verify the Arabic PDF (shaping, RTL tables, page breaks); formula-injection cases.
- **Reconciliation:** seeded mismatches are each detected.
- **Performance:** measure statement list and export time on realistic volumes before setting budgets. Do not state numeric budgets without measuring.

## 17. Execution phases

**Phase 0 — Inspection and report** (no code): findings, mapping of §7 onto the existing ledger, risks, gaps, proposed plan, ADR list.

**Phase A — Pilot-ready**
1. Agreements + commission recorded at capture (touches the payment path → ADR + approval; behind a flag).
2. Read models and endpoints: overview, transactions, drill-down.
3. CSV/Excel exports, basic PDF (watermarked "not final").
4. RLS and role tests; invariant job.
*Gate:* a teacher can see every pound with its commission and explain it; all §16 tests for these pass.

**Phase B — After first settlement**
Period closing and sealing, snapshots and hashes, reconciliation (manual import first), disputes, payouts workflow, audit log, verification page.

**Phase C — Growth**
Analytics rollups and charts, center view, accountant delegate, notifications, deterministic insights, forecast.

Each phase ends with: tests run and results, docs updated, known limitations listed.

## 18. Critical decisions needing an ADR or Omar's approval

| # | Decision | Notes |
|---|---|---|
| 1 | **Who bears gateway fees** (`fee_policy` default) | Small monthly payments make this matter; check real gateway fees first |
| 2 | **Collection and payout mechanism** | Does the gateway support splitting/settling to teachers? If not: platform collects, pays out manually, records it here |
| 3 | **Legal/tax form** for holding teacher funds and invoicing commission | Accountant and lawyer |
| 4 | **Refund window length** | Drives the pending balance |
| 5 | **Refund after payout** | Negative balance carried forward vs. recovered |
| 6 | **Commission on renewals** | Recommended: every payment, not first only |
| 7 | **Renewal grace window** | Needed for the renewal-rate metric |
| 8 | **Minimum monthly fee for centers** | Optional |
| 9 | **Center visibility of per-teacher detail** | Aggregates only vs. full |
| 10 | **PDF/Excel libraries** | Dependency approval |
| 11 | **Where this lives** | Which repository and app (SANAD vs. Main LMS), after inspection |

## 19. Suggested enhancements (not in scope until approved)

1. **Explain-this-number:** every figure opens the exact entries behind it (API returns a `derivation` list).
2. **Verifiable statements:** QR on the PDF opens a public page confirming hash and totals — no personal data.
3. **Payout calendar** with the next payout, labeled as an estimate until approved.
4. **Deterministic insights:** refund spike, renewal drop, income concentrated in one course — rule-based, with the evidence shown.
5. **Accountant delegate:** time-limited read-only link for a teacher's or center's accountant.
6. **Pricing simulator:** given term/monthly price and fees, shows the teacher's net per student, with assumptions visible.
7. **Amendment diff:** an amended statement shows exactly what changed versus the original.
8. **Data freshness banner** and "awaiting gateway confirmation" count.
9. **Cash-flow forecast** from active monthly subscriptions, labeled estimate.
10. **Teacher data portability:** one-click full export of their financial history (builds trust, also helps compliance).
11. **Accountant-ready monthly summary** (explicitly not a tax invoice).

## 20. Repository inspection checklist (Phase 0)

- Existing ledger: tables, double-entry or not, immutability, how refunds and vouchers post
- Payment webhooks: idempotency key, retry behavior, where entitlements are granted
- Whether any commission or fee logic already exists
- Subscription model: term vs. monthly, expiry, renewal
- Roles and permissions (RBAC), how center vs. teacher is modeled
- RLS policies relevant to finance tables and how `app_user` is used
- BullMQ queues and workers; storage layer for files
- Existing PDF/Excel/export code, if any
- Existing frontend finance screens, tokens, component library, i18n and RTL setup
- Docs that already describe any of the above

Report: what exists, what is missing, conflicts with this brief, proposed minimal plan.

## 21. Documentation and final report

Update, in the repository's own conventions: architecture notes, ADRs for §18 decisions, API contract, runbooks (closing a period, reconciliation, payout, recovering a failed export), metric definitions page.

Final report must separate **verified results** from **assumptions**, list files changed, tests run with results, known limitations, remaining work, and any dependency or architecture change with justification.
