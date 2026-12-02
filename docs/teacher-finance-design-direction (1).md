# Teacher Finance & Statements — Design Direction

**Working title:** Teacher Finance & Statements (TFS)
**Status:** Draft v0.1 — 22 November 2026
**Owner:** Omar
**Audience:** Omar, designers, and coding agents implementing the UI
**Companion file:** `teacher-finance-architecture (1).md` (data, ledger, exports, APIs)

> Direction, not decoration. Every color, motion, and interaction below has a stated meaning. If a visual choice cannot answer "what does this tell the user?", it does not ship.

---

## 0. Operating contract for design and coding agents

1. **Inspect first.** Read the existing repository, routes, component library, styling setup, tokens, i18n/RTL setup, and existing finance or dashboard screens before designing or changing anything. Preserve the existing styling architecture (do not migrate frameworks; do not add Tailwind or remove it based on this file).
2. **Use real contracts.** Build only on APIs that exist or are defined in the architecture file. No invented endpoints, no fake metrics, no placeholder production data. Development mock data must be clearly labeled.
3. **Complete states are part of the design** (§13): loading, empty, error, partial/stale, permission, disputed, amended, zero, negative, very large numbers.
4. **Do not add** cyberpunk/HUD styling, neon, glows, generic AI-dashboard patterns, unsupported superlatives, or decorative effects without meaning.
5. **Gates A–G** of Omar's Design Standard v1.0 apply (product truth, visual quality, workflow, responsive, accessibility, performance, i18n). Non-compensatory blockers: critical accessibility failure, broken primary task, misleading figure, serious privacy issue, unusable mobile layout.
6. **Stop and report** instead of guessing when an API or data source does not exist or a money figure cannot be traced to the ledger.

---

## 1. Users and context

| User | Context | Needs |
|---|---|---|
| **Teacher** | Mostly on a phone, Arabic-first, not an accountant | "How much did I earn, what's mine, what's pending, when do I get paid, can I trust it?" |
| **Center admin** | Desktop and phone, manages several teachers | Compare teachers, see totals, export for their accountant |
| **Platform finance (internal)** | Desktop | Close periods, reconcile, run payouts — functional, out of this file's visual ambition |

Design for the teacher first. If it works for a stressed teacher on a mid-range phone, it works for everyone.

## 2. Design thesis — "The Money Journey"

Every pound travels through a small number of states: it **arrives**, it **waits**, it is **shared**, it may **return**, and it is **sealed** into the record. The interface makes that journey legible, and each state owns a color, an icon, a word, and a motion. Learn the language once and the whole product reads at a glance.

Personality: **calm private-banking statement meets warm craft.** Precise, trustworthy, a little proud. Purposeful density (a ledger should be dense), with delight reserved for moments that matter: money arriving, a period being sealed, payout day.

Distinctiveness comes from three things, not from effects: the **Journey Bar** (§7.1), the **seal ritual** (§9), and a **strict color language**.

## 3. Color language

Six colors, each with one job. Color is *never* the only carrier of meaning (§15).

### 3.1 Palette and meaning

| Token | Light | Meaning | Use for | Never use for |
|---|---|---|---|---|
| `ink` (black) | `#0D0D0F` | **Authority and finality** | Body text, totals, primary buttons, sealed/closed state, paid-out | Decorative blocks |
| `white` | `#FFFFFF` | **Clarity** | Canvas, cards, "clean/settled" backgrounds | — |
| `emerald` | `#0E7C5F` (deep text: `#0A5C46`, tint `#E2F3EC`) | **Arrived and safe** — money received, confirmed, available | Incoming amounts, available balance, success confirmations, growth deltas | Primary buttons, generic highlights |
| `burgundy` | `#6B1A34` (tint `#F5E4E9`) | **Money leaving or needing a human decision** | Refunds, deductions, disputes, failed payouts, destructive confirmations | Normal "error toast" styling for non-money problems |
| `rosegold` | `#BC786C` (deep text: `#8E4F45`, tint `#F8E9E4`) | **The platform's share and trust** | Commission, the seal, verified marks, quiet milestones | CTAs, negative states, backgrounds of large areas |
| `lightblue` | `#CDE7F6` (deep: `#1C6592`, accent: `#7FB9E0`) | **In flight, information, "where you are"** | Pending/holding balance, scheduled payouts, info callouts, selection and focus, estimates | Success or error |

Neutrals (functional, not part of the six): `paper #F6F5F2` for subtle surfaces (optional, see §20), muted text `#5B5B63`, hairline borders `#DAD8D3`.

### 3.2 Rules
1. **Semantic colors are reserved.** They are used only for the meanings above. Buttons are **ink**, not emerald, so emerald always means "money arrived."
2. **Chart categories that are not money-state** (courses, cohorts) use a neutral ink ramp plus patterns/labels — never the semantic palette.
3. **Text on color:** use the *deep* variants for text on tints; use ink on `rosegold` and `lightblue` fills. Never place `rosegold` (`#BC786C`) text on white: it is only 3.48:1 and is for non-text elements.
4. **Red–green caution:** emerald and burgundy are hard to tell apart for some users. Money direction must also be carried by **sign (+/−), arrow glyph, and word**. Emerald vs. burgundy contrast is only ~2.2:1, so they are never the sole separator.
5. **Gradients:** none, except a very subtle metallic sheen on the rose-gold seal. No purple, no glow.
6. **Burgundy intensity:** a normal refund is a **burgundy tint** chip (it is routine, not alarming). **Solid burgundy** is reserved for things needing action: an open dispute, a failed payout.
7. **System errors** (network, server) are not "money burgundy": use ink text, an alert icon, and a plain-language message with a recovery action.

### 3.3 Verified contrast (WCAG 2.2, computed)

| Foreground on background | Ratio | OK for |
|---|---|---|
| ink on white | 19.4 | all text |
| muted `#5B5B63` on white | 6.7 | secondary text |
| burgundy `#6B1A34` on white | 11.5 | text |
| emerald deep `#0A5C46` on white | 8.0 | text |
| emerald `#0E7C5F` on white | 5.2 | text and icons |
| rosegold deep `#8E4F45` on white | 6.3 | text |
| rosegold `#BC786C` on white | 3.5 | non-text only (icons, borders, seal) |
| lightblue deep `#1C6592` on white | 6.3 | text and focus ring |
| ink on lightblue `#CDE7F6` | 15.1 | text |
| ink on rosegold `#BC786C` | 5.6 | text |
| white on ink / emerald / burgundy | 19.4 / 5.2 / 11.5 | button text |
| emerald deep on emerald tint | 6.9 | chips |
| burgundy on burgundy tint | 9.4 | chips |
| rosegold deep on rosegold tint | 5.3 | chips |
| lightblue deep on lightblue | 4.9 | chips |

Re-verify any new pairing before use. Do not rely on this table for colors it does not list.

### 3.4 Dark mode (planned; decision in §20)
Background `#0D0D0F`, surface `#17171B`, text `#F2F2F4`, muted `#A3A3AB`. Semantic colors shift to lighter variants: emerald `#3FCB9E` (9.5:1), burgundy `#D9738F` (6.3:1), rosegold `#E3A99D` (9.6:1), lightblue `#9AD0F0` (11.7:1). All pass on both dark background and surface.

## 4. Lifecycle state language

One vocabulary used everywhere (chips, rows, charts, PDF, emails):

| State | Color | Icon idea | Arabic label | Meaning | Motion cue |
|---|---|---|---|---|---|
| Pending | lightblue | ring that fills with time | قيد الانتظار | Held during the refund window | Ring progress |
| Available | emerald | check in circle | متاح | Yours to be paid out | Soft fill to emerald on maturity |
| Commission | rosegold | split mark | عمولة المنصة | The platform's share | Split animation (§8) |
| Refunded | burgundy tint | return arrow | مُسترد | Money returned to the student | Line retracts (§8) |
| Paid out | ink | arrow leaving | تم التحويل | Transferred to you | Settle and lock |
| Disputed | solid burgundy outline + speech icon | | قيد المراجعة | You objected, we're checking | Thread to the row |
| Sealed | rosegold seal on ink | seal | مُغلق ومُوثّق | Final and verifiable | Stamp (§9) |
| Estimated | dashed lightblue | tilde | تقدير | Not final | None (static dashed edge) |

Labels are starting points; have a native reviewer refine tone and terminology (§10).

## 5. Typography

- **Arabic-first.** UI font **Cairo** (already part of Omar's stack, covers Arabic and Latin). Alternative worth a specimen test with real data: IBM Plex Sans Arabic. Choose after testing long Arabic names, mixed Arabic/English, and large amounts. Subset and `font-display: swap`.
- **Numbers:** `font-variant-numeric: tabular-nums` everywhere amounts align. Default to **Western digits (0–9)** for finance with a user setting for Arabic-Indic digits. Format with `Intl.NumberFormat('ar-EG', { style: 'currency', currency: 'EGP', numberingSystem: 'latn' })`; do not hand-format.
- **Scale (starting point):** display 32/40 (hero figure), title 20/28, section 16/24, body 14–15/22, caption 12/16 (never below 12), table numerals 14.
- **Weights:** 700 for the hero figure and totals, 600 for headings, 400–500 for body. Avoid light weights for money.
- Optional ceremonial face for the **sealed statement title only** (a calligraphic Arabic display font such as Amiri), subject to specimen testing and licensing. Not used in the app chrome.

## 6. Layout and density

- 8-pt spacing grid. Purposeful density: related items stay close; no oversized cards holding a label and one line; no large dead zones between title and content.
- Ledger rows: 44 px comfortable, 36 px compact (user toggle). Touch targets ≥ 44 px on mobile.
- **Mobile is a redesign, not a shrink:** the ledger becomes grouped cards by day; filters in a bottom sheet; detail in a bottom sheet; the Journey Bar becomes a horizontally scrubbable summary.
- Desktop: two-pane ledger (list + detail drawer), sticky totals row, sticky table header.
- Content max-width for reading surfaces; tables use available width.
- Use logical properties throughout (inline-start/end) so RTL and LTR are both first-class.

## 7. Screens

### 7.1 Overview (home of the module)
Purpose: answer "how much is mine, what's pending, when do I get paid" in two seconds.

- **Hero figure:** *Net to you this period* — large ink number, with a one-line plain-language definition and an `as of` time.
- **The Journey Bar** (signature element): a single horizontal bar split into proportional segments:
  `Collected (emerald)` · `Pending (lightblue)` · `Commission (rosegold)` · `Refunded (burgundy tint)` · `Paid out (ink)`.
  Each segment is a button: tap filters the ledger to that state. Labels and amounts sit under the bar, so it works without color. Widths are honest (true proportions, minimum visible width with a note when a tiny segment is enlarged).
- **Next payout card:** date, amount, status; lightblue until approved, ink once sent; estimate marked with the dashed "تقدير" style.
- **Period switcher** (month) and a **freshness line**: "Updated 14:05 · 2 payments awaiting gateway confirmation".
- **Quick exports:** PDF / Excel / CSV for the current period.
- A compact trend (line chart) only if it helps comparison; no empty decoration.

### 7.2 Ledger (the statement)
The core screen. Dense, scannable, auditable.

- Columns: date · description (student/course) · type chip · gross · commission · net · running balance · state.
- **Row expand** (the "split" moment): shows `Paid 800 → You 720 + Platform 80`, gateway reference, the rate used (10%), and an **"Explain this number"** link to the exact ledger entries.
- Filters: period, type, state, course, subscription type, amount, search. Saved views. Group by day or course.
- Sign and glyph on every amount: `+ 720.00` (↓ in) / `− 720.00` (↑ out/back); numerals isolated for bidi.
- Selection and keyboard: arrow keys move, Enter expands, `/` focuses search; focus never hidden by sticky bars.
- Totals row sticky; totals update with filters and say what they cover.

### 7.3 Statements and exports
- Months displayed as **statement "sheets"**: draft (dashed lightblue edge, "not final"), closing (in progress), **sealed** (rosegold seal, ink ribbon, locked), **amended** (link to previous version with a diff).
- Per sheet: open, PDF, Excel, CSV; verification code and QR on the sealed PDF; "Report an issue with a line" opens the dispute flow.
- Export is asynchronous with real progress states (queued → preparing → ready → expires in N min). Never show "ready" before it is.

### 7.4 Analytics
- Charts follow Omar's data-visualization rules: line for trends, bars for category comparison, tables for exact values, no pie/donut unless a few parts of a whole; label axes, units, ranges; distinguish missing from zero; accessible table alternative for every chart; annotate unusual changes only when evidence supports it.
- Every KPI card shows **name, definition (tooltip), unit, timeframe, source, and an estimated/as-of flag** where relevant.
- Money-state series use the semantic colors; non-money categories use the neutral ramp.
- Candidate views: revenue trend, term vs. monthly mix, active paying students, new vs. renewing, refund rate, payout lag.

### 7.5 Dispute flow
- From any line: **"Something looks wrong"** → choose a reason, add a note, optionally attach a file → submitted state with a visible thread attached to the row (solid burgundy outline, small speech glyph).
- Status stepper: Received → Under review → Answered → Resolved. Always shows who is expected to act next and when you will hear back (only if that commitment is real).
- Resolution that changes numbers creates a visible adjustment line, never a silent edit.

### 7.6 Payouts
- Timeline stepper: Requested → Approved → Sent → Received (lightblue → ink). Reference number, method, expected date (estimate-labeled), and a "Report not received" action after the expected date.

### 7.7 Center view
- Teachers as rows with the Journey Bar in miniature; sort and compare; drill into a teacher according to the visibility decision (architecture §18, #9). Aggregates by default; exports pseudonymize students.

## 8. Interaction and motion language

Principle: **motion carries meaning about money.** Direction is **vertical** so it never needs mirroring in RTL: incoming money draws **downward into** the balance; money leaving or returning retracts **upward**. If a motion cannot be explained in one sentence, remove it.

| Moment | Motion | Meaning | Duration | Reduced-motion version |
|---|---|---|---|---|
| New payment arrives | Thin emerald line draws down into the hero figure; number counts up once | "Money arrived" | 600 ms | Number updates with a 1 s emerald highlight, no draw |
| Pending → available | Lightblue ring completes and fills to emerald | "Time passed, now yours" | 320 ms | Instant color swap with the label change |
| Row expand (split) | Amount divides: ink bar splits into emerald (yours) and rosegold (platform) segments with true proportions | "This is exactly where it went" | 320 ms | Static split bar |
| Refund | Burgundy line retracts upward; amount struck into the refunded chip | "Money went back" | 320 ms | Chip appears |
| Segment tap (Journey Bar) | Segment lifts 2 px, others dim to 60%; ledger filters | "You're looking at this slice" | 200 ms | Outline only |
| Period sealed | See §9 | "Final and verifiable" | ~900 ms | Seal appears statically |
| Export ready | Button morphs to "Download", subtle emerald check | "Done" | 200 ms | Text change |
| Skeletons | Neutral gray shimmer (not colored) | "Loading, not empty" | loop, 1.4 s | Static gray |

Tokens: durations `120 / 200 / 320 / 600 ms`; ease-out `cubic-bezier(0.2, 0.8, 0.2, 1)` for entrances, ease-in `cubic-bezier(0.4, 0, 1, 1)` for exits. Animate `transform` and `opacity` only. Count-up runs **once per view**, never on every re-render. Respect `prefers-reduced-motion`. No sound. Optional light haptic on mobile at seal and payout confirmation.

Feedback rule: every meaningful action gets visible confirmation, and success is shown only **after** the system confirms it.

## 9. Delight moments (restrained on purpose)

1. **First payment:** a one-time quiet message — the first emerald line draws, with a short line of text acknowledging it. No confetti.
2. **The seal ritual:** closing a month presents the sheet as paper; the rosegold seal presses in (slight scale 1.08 → 1.0, brief sheen sweeping once), the ribbon turns ink, the sheet locks. It is the one place metallic detail appears.
3. **Payout day:** the Next payout card changes from lightblue to ink and shows the reference.
4. **Quiet milestones** (for example, the first 100 paying students, reported only from real data): a single rosegold shimmer pass over the stat, one line of text, dismissible. No gamified pressure, streaks, or loss-framing.
5. **Useful empty states:** show the Journey illustrated as a small diagram of the five states with the sentence "Your first payment will appear here," instead of a blank panel.

## 10. Voice and microcopy

- Plain Arabic first, precise numbers, no jargon, no superlatives, no hype. Say what happened, what it means, and what to do next.
- Every figure that could be misread has a one-line definition available on tap.
- Examples (to be refined by a native reviewer and kept in a localization file, never hard-coded):
  - Arrival: «وصلك ٧٢٠ جنيه من اشتراك طالب (الترم). عمولة المنصة ٨٠ جنيه.» (Show digits per the user's numeral setting.)
  - Pending: «المبلغ ده متاح بعد انتهاء فترة الاسترداد.» followed by the date.
  - Estimate: «تقدير — ممكن يتغير لحد ما يتم الاعتماد.»
  - Empty: «أول عملية دفع هتظهر هنا.»
  - Failure: say what failed, whether any money moved, and the next step. Example: «ما قدرناش نجهّز الملف. لم يتأثر رصيدك. حاول تاني.»
- Do not claim anything the system does not do (no "instant," "guaranteed," or "secure" without evidence).
- Build strings with full-sentence templates (no concatenated fragments) so word order can change.

## 11. Charts and data display rules

- Tables for exact values and audit; charts for pattern and comparison.
- Honest scales (bars start at zero), units and time range on every chart, missing data ≠ zero.
- Semantic colors for money states only; categories use the neutral ramp with direct labels and patterns.
- Every chart has a keyboard-reachable data table alternative and accessible names.
- Large numbers: abbreviate only in compact contexts and always expose the full value on focus/hover and in the table.

## 12. Components and tokens

Core components: Journey Bar, State Chip, Money Amount (sign + glyph + bidi-isolated + tabular), KPI Card (with definition and as-of), Ledger Table/Card List, Split Bar, Statement Sheet (with seal states), Export Job Button, Stepper (payout/dispute), Filter Bar and Bottom Sheet, Freshness Line, Empty/Error/Stale panels.

Token starting point (adapt names to the existing token system; do not duplicate it):

```css
:root {
  --ink: #0D0D0F;        --white: #FFFFFF;      --paper: #F6F5F2;
  --muted: #5B5B63;      --hairline: #DAD8D3;

  --emerald: #0E7C5F;    --emerald-deep: #0A5C46;   --emerald-tint: #E2F3EC;
  --burgundy: #6B1A34;   --burgundy-tint: #F5E4E9;
  --rosegold: #BC786C;   --rosegold-deep: #8E4F45;  --rosegold-tint: #F8E9E4;
  --blue-tint: #CDE7F6;  --blue-deep: #1C6592;      --blue-accent: #7FB9E0;

  --focus-ring: 0 0 0 2px var(--white), 0 0 0 4px var(--blue-deep);
  --dur-1: 120ms; --dur-2: 200ms; --dur-3: 320ms; --dur-4: 600ms;
  --ease-out: cubic-bezier(0.2, 0.8, 0.2, 1);
  --ease-in: cubic-bezier(0.4, 0, 1, 1);
}
@media (prefers-color-scheme: dark) { /* optional, see §20 */
  :root {
    --ink: #F2F2F4; --white: #0D0D0F; --paper: #17171B; --muted: #A3A3AB;
    --emerald: #3FCB9E; --burgundy: #D9738F; --rosegold: #E3A99D; --blue-tint: #9AD0F0;
  }
}
```

## 13. State matrix (every screen and component)

Loading (skeleton, not spinner-only) · Empty (first-time, filtered-to-nothing) · Error (with recovery) · Partial / stale (freshness line, "awaiting gateway confirmation") · Offline (last known data with timestamp, exports disabled with reason) · Permission denied (what you can't see and why) · Disputed · Amended · Zero · Negative balance (shown plainly with explanation, never hidden) · Very large amounts · Very long Arabic names and mixed-direction text · Export queued / running / failed / expired · Period open / closing / sealed.

## 14. Internationalization and RTL

- Direction at document/component level, logical CSS properties, no manual row reversing.
- **Isolate amounts, IDs, references, and Latin tokens** in mixed text (bidi isolation) so signs and decimals never jump sides.
- Mirror directional icons only when meaning depends on direction; the vertical money motion needs no mirroring.
- Test LTR and RTL separately; test mixed Arabic/English in headings, tables, filters, charts, and validation messages.
- Locale-aware dates, numbers, currency; numeral system setting honored in UI, Excel, and PDF.
- Text expansion allowed everywhere; no text in images.

## 15. Accessibility

- WCAG 2.2 AA baseline. Contrast per §3.3.
- **Color is never the only signal:** sign, glyph, and label accompany every state color; Journey Bar segments have visible labels and amounts.
- Keyboard: every action reachable; visible, unobscured focus (`--focus-ring`, light-blue-deep with white offset); sticky headers must not cover the focused row.
- Tables use real table semantics with headers and scope; mobile card lists keep a logical reading order.
- Live updates (a new payment arriving) are announced politely (`aria-live="polite"`), not stealing focus.
- Touch targets ≥ 44 px; text resizes to 200% without loss; reduced motion honored.
- Screen-reader names for amounts read as words ("plus seven hundred twenty Egyptian pounds"), not symbols.

## 16. Performance

- Virtualize long ledgers; paginate with cursors; keep first meaningful paint fast on mid-range phones.
- Animate only transform/opacity; lazy-load charts; subset fonts; avoid layout shift (reserve space for the hero figure and bars).
- Measure on realistic devices and networks before declaring budgets. No numeric budget is claimed here without measurement.

## 17. The printed / PDF statement

- Layout: header with party name and period, **seal block** (hash short code and QR to the verification page), opening and closing balance, totals by state, movement table, footer with page numbers and the "not a tax invoice" note.
- **Grayscale-safe:** meaning survives black-and-white printing through signs, labels, and glyphs, with color as reinforcement only.
- Arabic shaping and RTL tables verified visually; fonts embedded; numerals follow the user's setting.
- Unsealed exports carry a clear **"Not final"** watermark; sealed ones show the seal and verification code.

## 18. Anti-patterns for this module

- Purple/gradient "AI dashboard" looks, neon, glow, HUD or terminal motifs, sparkles with no meaning.
- Confetti, streaks, urgency or loss-framing ("you're losing money"), any dark pattern.
- Donut charts for ledger breakdowns; fake or animated placeholder charts; invented metrics or testimonials.
- Emerald or burgundy used as decoration; buttons in semantic colors.
- Huge empty areas, oversized cards with a single line, tiny low-contrast labels.
- Success messages before confirmation; "ready" exports that aren't; hidden negative balances.
- Hover-only information; placeholder-only labels; color-only status.
- Mobile layouts that are compressed desktop tables.

## 19. Review and acceptance

Score with Omar's scorecard (product fit 15, usability 15, identity 15, hierarchy/density 10, accessibility 15, responsive 10, content/trust 10, performance/reliability 10); each score gets an observation, evidence, and next action.

Acceptance checklist:
- Overview answers the three teacher questions without scrolling on a typical phone.
- Every figure drills down to its entries; every KPI shows definition, unit, timeframe, source, and flags estimates.
- Color language is consistent across app, charts, exports, and PDF; nothing relies on color alone.
- All §13 states designed and implemented.
- RTL and LTR verified with real Arabic data (long names, mixed text, large and negative amounts).
- Keyboard-only and screen-reader pass completed on Overview, Ledger, and Statements.
- Reduced-motion behavior verified for each §8 row.
- Arabic PDF and Excel opened and checked visually.
- No fake data in production paths; development mock data labeled.

## 20. Open decisions

| # | Decision | Note |
|---|---|---|
| 1 | White canvas here vs. SANAD's Light Papyrus identity | Emerald is shared; this module's palette is white/ink-led. Decide whether TFS sits inside SANAD's shell or has its own surface |
| 2 | Optional `paper` surface tint | Helps layering; can be dropped to stay pure white |
| 3 | Default numeral system (Western vs. Arabic-Indic) | Recommended: Western with a user toggle |
| 4 | Final Arabic UI font | After a specimen test with real data |
| 5 | Dark mode in v1 or later | Tokens are ready; implementation is extra scope |
| 6 | Seal visual (illustration, tone) | Needs a designer pass; keep it restrained |
| 7 | Native-language review of microcopy and state labels | Required before release |

## 21. Handoff deliverables from the design phase

1. Token file mapped onto the existing token system.
2. Specimen test (fonts, numerals, bidi) on real data.
3. Overview, Ledger, and Statements designed at mobile, tablet, and desktop in RTL and LTR.
4. Motion spec (§8) as a short prototype or documented keyframes.
5. Component states sheet (§13).
6. PDF statement design with Arabic proof.
7. A written report separating verified results from assumptions.
