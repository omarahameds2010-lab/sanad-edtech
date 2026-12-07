# Teacher Finance & Statements (TFS) — implementation notes

**Status:** Phase A read model (ledger-derived statement) implemented 6-7 December 2026.
Commission, balances, payouts and sealed statements are **not** implemented yet.
**Design briefs:** `docs/teacher-finance-design-direction (1).md` and
`docs/teacher-finance-architecture (1).md`.

## Where

| Layer | Path                                                                                                                      |
| ----- | ------------------------------------------------------------------------------------------------------------------------- |
| API   | `apps/api/src/modules/finance/` (`finance-period.ts`, `finance.service.ts`, `finance.controller.ts`, `finance.module.ts`) |
| Web   | `apps/web/app/teacher/payments/` (`page.tsx`, `finance.module.css`, `lib/finance.ts`)                                     |

## Endpoints

All are tenant-scoped (Host-resolved tenant, PostgreSQL RLS plus an explicit
`tenantId` in every query), read-only, and require `payment: read`
(TEACHER role has it).

| Endpoint                                                                                                  | Purpose                                                                         |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `GET /api/v1/teacher/finance/overview?period=YYYY-MM`                                                     | Period totals, paying students, pending gateway confirmations, statement months |
| `GET /api/v1/teacher/finance/transactions?period=&state=&courseId=&q=&minMinor=&maxMinor=&cursor=&limit=` | Cursor-paginated statement lines with filter-scoped totals                      |
| `GET /api/v1/teacher/finance/transactions/:entryId`                                                       | The double-entry derivation behind one line                                     |
| `GET /api/v1/teacher/finance/trend?months=6`                                                              | Last N Cairo months (1–12)                                                      |
| `GET /api/v1/teacher/finance/breakdown?period=`                                                           | Per-course attribution of the month's ledger amounts                            |

Money leaves the API as digit strings of **minor units** (piastres) next to
`currency` and `asOf`.

## Data sources

- `ledger_entries` with `accountCode = 'CUSTOMER_CLEARING'`: one CREDIT per
  captured payment, one DEBIT per settled refund. Every displayed total is a
  sum over these rows; there is no separate counter.
- `payments` (status, provider, provider transaction reference),
  `orders`/`order_items` (course names and weights), `refunds` (reason,
  status).
- `payingStudents` counts distinct students with at least one capture in the
  period.

## Calendar and money rules

- A month is a Cairo calendar month (`Africa/Cairo`), resolved with Intl zone
  data so DST boundaries are correct. Never a fixed offset.
- Amounts are `BIGINT` minor units end to end. No float math. The per-course
  split is integer division with the remainder assigned to the largest item,
  so the parts always sum back to the entry amount.

## Not tracked yet (reported honestly, never estimated)

| State                  | Missing prerequisite                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| Commission (rose gold) | Rate snapshot recorded at capture + reversal at the original rate on refund (touches the payment path → ADR) |
| Pending / available    | Refund window length + `available_at` on entries                                                             |
| Paid out / next payout | Payout records and workflow                                                                                  |
| Sealed statement       | Period closing, snapshot, content hash, verification page                                                    |
| PDF / Excel export     | Export service + approved libraries                                                                          |
| Disputes               | Dispute table and lifecycle                                                                                  |

The UI renders these as "لسه مش متتبع" and never shows an estimated number
for them.

## Verification

```powershell
pnpm --filter api exec jest --config jest.config.js --runInBand finance
pnpm --filter web test
pnpm --filter web exec tsc --noEmit
pnpm --filter api exec tsc --noEmit
pnpm build
```

`finance-period.spec.ts` covers Cairo DST month bounds; `finance.service.spec.ts`
covers tenant-scoped queries, totals, pagination, filters, trend and the
proportional attribution. `apps/web/app/teacher/payments/lib/finance.test.ts`
covers formatting, numerals, CSV safety, day grouping and saved-view storage.

## Known limits

- No hosted API: the demo API runs locally on `:3002` behind a tunnel.
- The per-course breakdown scans at most 5,000 ledger entries per month and
  says `truncated: true` instead of pretending it is complete.
- The web sheet is a paper surface inside the dark teacher shell. Dark mode,
  the final Arabic font (Cairo specimen) and whether TFS gets its own shell
  remain open decisions from the design brief.
- The numerals toggle and saved views are stored per device in
  `localStorage`; there is no server-side user preference yet.
