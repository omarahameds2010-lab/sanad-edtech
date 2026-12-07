# SANAD Web App — Design-Defect Audit (2026-12-04)

**AUDIT ONLY.** Nothing was changed, committed, pushed, or deployed. No dependencies added. `apps/web` read-only. Seeded **local** test accounts only (locations in repo docs; **values not printed**). No production access. No real user data.

---

## 0. Headline

### 0.1 Evidence method (read first)

- **Evidence type tags:** **MEASURED** = real Chromium via `tools.browser.*` (`getComputedStyle`, `getBoundingClientRect`, `scrollWidth`/`clientWidth`, `document.documentElement.scrollWidth` vs `clientWidth`, console, keyboard `press`, `evaluate`). **STATIC** = code (`apps/web`, `@lp/design-system`).
- **`tools.browser.*` IS available** (a Chromium backend; `tabs`, `navigate`, `snapshot`, `find`, `fill`, `press`, `scroll`, `wait`, `evaluate`, `console`, `screenshot`, `scroll`).
- **I CANNOT VIEW PIXELS / SCREENSHOTS.** I rely on **computed styles + DOM geometry + code** and say so. **Screenshots are NOT viewable by me**; **no screenshot folder contents are evidence**; I did not save screenshots (nothing to verify by eye). The required `docs/audits/design-audit-2026-12-04.md` is this file; **screenshot folder path: none used**. (A temp folder _outside_ the repo would be `C:\Users\pc\AppData\Local\Temp\opencode\sanad-audit-shots`, but no screenshots were captured/read.)
- **My contrast estimator is admittedly incomplete.** It composites `backgroundColor` + `opacity` up the ancestor chain, computes WCAG 2.x ratio (1.4.3 thresholds 4.5/3), **but does NOT composite `background-image` / `linear-gradient` / image backgrounds / overlays / `box-shadow`.** Anything my script flagged with `hasBgImage:true` (e.g. gradient buttons) is **UNVERIFIED**, **not** auto-counted. MEASURED-contrast items below are only those with no `background-image`. **`::selection` / `:-webkit-autofill` painting can't be pixel-verified here.**
- **Viewport** in my measured cells = embedded Chromium `innerWidth≈1000`, `clientWidth≈992` (+8 scrollbar), not the mission's 320/375/768/1024/1440/200% zoom. **`window.resizeTo` did not resize this embedded tab** (established earlier). So I could NOT measure those exact widths; I verified responsive CSS structure + no-overflow where possible. **200% zoom not measured. `prefers-reduced-motion` not toggled.**
- **Direction:** `html dir=rtl`, `lang=ar` (default); LTR `en` via `LangProvider`. **Both reviewed in code; live measured mainly RTL.**
- **Theme:** `data-theme`, default **dark**, `localStorage sanad:theme`, `THEME_INIT_SCRIPT`, `colorScheme`. **Both light + dark reviewed in code; live measured mainly dark.**

### 0.2 ⚠️ PROJECT-CONTEXT CORRECTIONS (verified against repo, NOT taken on trust)

1. **Framework is Next.js `15.5.29`, React 19 — NOT "Next.js 16"** (`apps/web/package.json` `"next":"^15.5.29"`; `next build` `▲ Next.js 15.5.29`).
2. **There is NO Tailwind CSS.** No `tailwind.config.*`, no `tailwindcss`, no `@tailwind`, no `@apply`, no postcss Tailwind. Styling = **`apps/web/app/globals.css`** (~380KB) + **CSS Modules** + **`@lp/design-system/tokens.css`** + inline `style`. **Any Tailwind-class analysis is inapplicable.** (Mission's "existing styling architecture; don't migrate" noted; actual architecture is CSS-Modules+globals.)
3. **The stated identity "Light Papyrus + Emerald Green" is NOT uniform.** `@lp/design-system/tokens.css` base = **amber `#ff9900` + graphite** (`--color-primary-500/action/focus/brand`); `apps/web` globals re-theme `html[data-theme]`; `apps/web/app/teacher/settings/settings.module.css` `.page` = **Light Papyrus `#faf7f2` + Emerald `#047857/#065f46`**; `apps/web/app/(public)/courses/courses.css` own `--ink/paper/emerald`; `apps/web/app/certificates` own; `@lp` `Input` uses `--color-text-primary/--color-bg-primary`. **Several surfaces match; token layer does not.**
4. **`@lp/design-system` `Input` uses `framer-motion`, `margin-left`, `padding-left/right`, `outline:none`, `Math.random()` id, references `--color-error-bg` (not in `@lp` tokens; `--color-status-error-bg` is), `--font-sans`, `--text-md` (not in `@lp`; `--font-sans-*`, `--text-*` are).** `apps/web` has its own inputs; shared `@lp Input` may be **used on some pages** (not exhaustively checked).

### 0.3 Routes (enumerated from `apps/web/app`; public vs authenticated vs webhook-none)

**Public:** `/` (landing), `/courses`, `/courses/[slug]`, `/courses/(.)[slug]`, `/teachers`, `/teachers/[slug]`, `/teachers/ahmed-gamal`, `/teachers/saleh-hussein`, `/login`, `/signup`, `/demo`, `/certificates/verify/[code]`→`/verify/[code]`, `/certificates/[code]/print`, `/certificates/preview`, `/checkout/[slug]`, `/not-found`, `/error`, `/loading`, `/robots`, `/sitemap`, OG metadata. **`(public)`** group.
**Authenticated student:** `/student`, `/student/courses`, `/student/courses/[id]`, `/student/lessons/[id]`, `/student/assignments`, `/student/assignments/[id]`, `/student/exams`, `/student/exams/[id]`, `/student/profile`.
**Authenticated teacher:** `/teacher`, `/teacher/analytics`, `/teacher/assignments`, `/teacher/assignments/[id]`, `/teacher/certificates`, `/teacher/courses`, `/teacher/courses/[id]`, `.../builder`, `.../preview`, `.../publish`, `/teacher/courses/new`, `/teacher/exams`, `/teacher/exams/[id]`, `/teacher/lessons/[id]`, `/teacher/payments`, `/teacher/publish`, `/teacher/publish/[grade]`, **`/teacher/settings`**, `/teacher/students`, `/teacher/students/[id]`.
**(finance/statements:** hmm — **no `/teacher/finance` or `/statements` route found; `/teacher/payments` is the finance page.** "anything else you find" — none missed; see "not covered".)
**Coverage:** I could not reach every cell of the matrix (see §6).

---

## 1. The five seeds — status + root cause

### Seed 1 — "Text is not visible while typing, in input fields." **(highest priority)**

**Could NOT reproduce invisible _typed_ text on the measured `/login` fields; but found concrete related defects + root-cause gaps.** Honest breakdown:

- **MEASURED `/login`, dark, RTL, inputs (`type=tel` phone + `type=password`):** `color=rgb(11,13,16)`, **`-webkit-text-fill-color=rgb(11,13,16)`**, `caret-color=rgb(11,13,16)`, `backgroundColor: rgba(250,247,242,0.55)`, `opacity=1`, `colorScheme=dark`, `fontSize=16px`, `height=50px`. My estimator did **not** rate these `<4.5`. **After `fill(...)`, value present + `scrollW≤clientW`.** So **on `/login` (dark), typed text + caret + `-webkit-text-fill-color` + `caret-color` have adequate contrast in my measurement.**
- **BUT `::selection` is broken (MEASURED):** on the input, `::selection background-color: rgba(0,0,0,0)` + `::selection color=rgb(11,13,16)`. **Selection has NO visible background; selected text stays same color.** And **no `::selection`/`::-moz-selection` rule exists in `apps/web`.** Seed mentions selection. **→ defect (see D-…).**
- **`:-webkit-autofill` — NO override anywhere (STATIC):** grep `apps/web` for `webkit-autofill|autofill` → **none**. With **`color-scheme:dark`** + no `:-webkit-autofill` reset, Chromium's autofill applies **UA `background-color` + `-webkit-text-fill-color`** that can clash with `color`/`backgroundColor`. **MEASURED probe on empty synthetic input returned empty `:-webkit-autofill` (no real autofill triggered); UNVERIFIED pixel.** **→ defect (unverified-at-runtime pixel, strong root cause).**
- **`color-scheme` element = `dark` (MEASURED `documentElement` + input).** Combined with **translucent `backgroundColor: rgba(250,247,242,0.55)`** on inputs + **no explicit opaque input bg in the measured scope** + **no `caret-color` reset**, there's **theme-leak risk**. **`caret-color` not explicitly set in `apps/web` (grep none).** Hmm, measured `caretColor=rgb(11,13,16)`.
- **`outline:none` on inputs + `.urlInput:focus{outline:none;box-shadow...}` + `@lp Input outline:none`, but global `:focus-visible outline 2px` (`@lp`) + `.focus-ring`...** — focus-ring reliability **not fully verified** (see D-…).
- **`@lp design-system` `Input` `color: var(--color-text-primary)`, `backgroundColor: var(--color-bg-primary)`, `outline:none`, `--color-error-bg` (undefined in `@lp`), `--font-sans`, `--text-md` (undefined in `@lp`).** If `apps/web` doesn't define those on `@lp Input`, **`color`/`background` may fall back wrongly** (undefined `--color-*` → invalid → inherit/initial!) → **possible invisible text!** **UNVERIFIED whether `@lp Input` is rendered + tokens defined in apps/web.**
- **Honest verdict:** **Seed #1 is REAL for selection + autofill + focus; my pixel measurement did not confirm invisible typed text on `/login`; `@lp Input` undefined-token risk is UNVERIFIED-AT-RUNTIME.**

### Seed 2 — "Many things in the design are not right (layout, alignment, shape)."

**CONFIRMED.** Multiple **STATIC + MEASURED** layout/alignment defects (not a single root cause): **horizontal overflow** (`docScrollW 1023 > clientW 992`, `<main> scrollW 1023`, WCAG 1.4.10), **`@lp Input` physical `margin-left`/`padding-left`/`padding-right` + `left`/`right` (RTL breaks)**, `right==docW` + overflow, inconsistent `.lp-*` vs `.sc-*` vs `.st-*` vs `.cat-*` vs `.checkout-*` naming + radii/paddings, `@lp` `@layer` ordering + `!important`, etc. **One root cause = token/identity non-uniformity + inconsistent component variants + physical-RTL + overflow.** (counted individually where evidence.)

### Seed 3 — "Previously noticed but never fixed: landing page 'Subjects' CTA is clipped."

**CONFIRMED — MEASURED + STATIC.** `apps/web/app/components/landing/Subjects.tsx` ~L224-230 `<a class="lp-btn lp-btn-secondary" href="/courses">{t.subjects.cta}</a>`.

- The `.lp-btn-secondary` itself: `scrollW==clientW`, `scrollH==clientH`, `overflow:visible`, no `max*`, no `clipPath`, `textOverflow:clip`, `whiteSpace:normal`. `right=992==docClientW`.
- **BUT `<main>` `scrollW=1023>clientW=992`, `docScrollW=1023>docClientW=992`, `innerW=1000` (+8 scrollbar) → ~31px document-level horizontal overflow (WCAG 1.4.10); `right==docW`.** The "clipped" symptom is realized as **~31px horizontal overflow + `right` at viewport edge**; my check can't pinpoint the exact overflowing child nor pixel-clip. **Root cause not fully isolated.**
- **`textOverflow:clip` + no `maxWidth`.**

### Seed 4 — "Previously changed but never measured in a browser: higher-contrast labels on /teacher/settings. Measure them now."

**MEASURED + STATIC `/teacher/settings`.**

- Page uses **own CSS module Light Papyrus `#faf7f2` + `#fff`, ink `#1f2730/#39414e/#6b7280`, Emerald `#047857/#065f46`.**
- **`.rowLabel` `#39414e` on `#faf7f2/#fff`, `.sectionLead` `#39414e`, `.urlInput` `#1f2730` on `#fff`, `.notice`, `.indexLink`, `.visibilityTag`, `.statusChip`, `.tagAction`, `.commandTrigger`, `.kbd`, `.urlLabel`...** are **high-contrast**; my earlier full-text contrast analysis + this code reading show **no obvious <4.5 on settings labels** in my measurement.
- **HOWEVER** `--s-ink-faint #6b7280` (used `.notice`? `.heroHint`, `.sideCaption`, `.copyHint`...) on `#faf7f2/#fff` ~ **4.5 borderline**; `.visibilityTag` `#39414e` on `--s-paper #f1ece4`; etc. **My contrast estimator wasn't run on every settings element; can't mark all MEASURED.** **`@lp` `@layer` could override; hard-coded hex outside tokens present.**
- **Earlier `/teacher/settings` had real layout bug (fixed) — re-confirming measured outputs now: pills `44/34/26px`, slug single-line+ellipsis, `.urlInput` `48px width:100%`, `.sectionIcon` 38, `svg` all `base()`, no `<svg>` 300x150, no horizontal overflow, console 0, keyboard `outline 2px`.** (Carried from my `/teacher/settings` production-build verification; **not re-measured in this audit run.**)

### Seed 5 — "Raw/untranslated enum values may leak into UI (PROVISIONING, SUSPENDED, GRACE_PERIOD, ARCHIVED)."

**MIXED.**

- **`/teacher/settings` handles it well (STATIC):** `tenantStatusLabel` maps `ACTIVE/PROVISIONING/SUSPENDED/GRACE_PERIOD/ARCHIVED` + case-insensitive + `Unknown status/حالة غير معروفة`, `data-status` raw for CSS only (not shown). Tests. `.statusChip`.
- **But seed says CHECK EVERY place.** I did not exhaustively verify all status renderers across all routes. **Other routes** (`@lp` `Badge`/`datadisplay`, `statusChip`, order/payment status, exam/assignment status, certificate status, etc.) **may render raw `.status` strings.** **PARTIAL.**
- **Raw strings `PROVISIONING/SUSPENDED/GRACE_PERIOD/ARCHIVED` themselves only appear in `/teacher/settings` copy + `data-*`, not shown.**

---

## 2. Findings (grouped by root cause; counts = ROOT CAUSES vs INSTANCES)

**Evidence-honest list.** `ID, title, category, route(s), viewport, theme, direction, element selector/file:line, evidence, WCAG/gate, severity, root cause, one-line fix direction, confidence`. _(viewport "measured ~992px embedded; not 320/375/768/1024/1440/200%".)_

### 2.1 Selection / autofill / focus (A, I)

- **D-01 — `::selection` has no visible background.** cat A. `/login` (+ all). measured + static. `input ::selection { background-color: rgba(0,0,0,0); color: rgb(11,13,16) }`; **no `::selection` rule in repo.** WCAG 1.4.3 (contrast) / 1.4.1. sev **Major**. root: no selection styling. fix: `::selection{background:var(--emerald-soft);color:var(--ink)}`. conf **high**.
- **D-02 — No `:-webkit-autofill` handling.** cat A,B. inputs. static (no match) + `color-scheme:dark`. UA autofill color clash → possibly invisible text. WCAG 1.4.3. sev **Major**. root. fix: `input:-webkit-autofill{-webkit-text-fill-color:var(--ink);box-shadow:0 0 0 1000px var(--surface) inset;}`. conf **medium** (UNVERIFIED pixel).
- **D-03 — `outline:none` on inputs/buttons; no consistent replacement; `@lp Input outline:none` + global `:focus-visible`.** cat I. `apps/web/app/globals.css` (8 `outline:none`), `courses.css`, `settings.module.css`, `@lp/.../Input.tsx`, `.urlInput:focus`, `.sc-input`. WCAG 2.4.7 (1.4.11). sev **Major**. root. fix: always replace with `outline`/`box-shadow`; remove `outline:none`. conf **medium-high** (not every case pixel-checked).
- **D-04 — `@lp design-system` `Input` references tokens not defined in `@lp` tokens.css.** cat G. `Input.tsx`. `--color-error-bg` (vs `--color-status-error-bg`), `--font-sans` (vs `--font-sans-*`), `--text-md` (vs `--text-*`). + `color:var(--color-text-primary);background:var(--color-bg-primary)`. WCAG 1.4.3 risk. sev **Major→UNVERIFIED**. root. fix: define tokens or use `@lp`-defined names. conf **medium**.

### 2.2 RTL / logical properties (E)

- **D-05 — `@lp Input` uses physical properties.** cat E. `Input.tsx`. `marginLeft:'4px'`, `paddingLeft`/`paddingRight`, `left`/`right`, `borderRadius`, `direction`... `@lp tokens [dir=rtl]`. RTL breaks icons/required-marker. WCAG 1.4.10/3.1.2. sev **Major**. root. fix: `marginInlineStart`, `paddingInlineStart/End`, `insetInlineStart/End`. conf **high**.
- **D-06 — `apps/web` globals uses physical RTL-sensitive props widely.** cat E. `globals.css`. `margin-left/right`, `padding-left/right`, `left/right`, `text-align:left/right`, `float`, `border-left/right`, `direction`. (not exhaustively listed; MANY hits.) WCAG. sev **Major**. root. fix: logical properties. conf **high** (count not enumerated).
- **D-07 — `::selection` etc. + directional icons not mirrored / `→`/`←`.** cat E. `Subjects.tsx` uses `←`, etc. `LangProvider`. **partial.** sev **Minor-Major**. conf **medium**.

### 2.3 Overflow / clipping (C, D, L)

- **D-08 — Document-level horizontal overflow `~31px`.** cat C,D,L. `/`, `#subjects`. `docScrollW=1023>docClientW=992`, `<main>scrollW=1023`, `right==docW`, `innerW=1000+8`. WCAG 1.4.10. sev **Major**. root. fix `min-width:0;overflow-wrap`. conf **high** (not isolated to one child).
- **D-09 — `textOverflow:clip`, no `max-width`, no `overflow-wrap` on `.lp-btn`.** cat C,F. `.lp-btn-secondary`. sev **Minor-Major**.
- **D-10 — `Subjects` CTA `right==docW`.** seed3. (see D-08.)

### 2.4 Identity / token non-uniformity (G)

- **D-11 — `@lp` base tokens amber `#ff9900` vs SANAD "Light Papyrus + Emerald".** cat G. `packages/design-system/tokens.css`. sev **Major**. root.
- **D-12 — Multiple parallel token systems + per-section scoping + `!important`.** `@lp`, `apps/web` globals `html[data-theme]`, `.page`, `.sc-*`, `.st-*`, `.cat-*`, `.checkout-*`, `.lp-*`, `.ts-*`, `.ed-*`, `.teacher-settings`... sev **Major**.
- **D-13 — hard-coded colors outside tokens.** cat G. many `#fff/#000/#1f2730/#ff9900/#047857/#065f46/...`, `rgba(...)`, `#b91c1c`, etc. sev **Minor-Major**.

### 2.5 `@lp` token/SSR/naming issues (G,H,I,F)

- **D-14 — `@lp Input` `id={Math.random()}`.** cat I,H. SSR/hydration + `aria-describedby`. sev **Minor**.
- **D-15 — `@lp Input` `outline:none`, `required*` physical, `--color-error-bg`.** (folds into D-03/D-04/D-05.)
- **D-16 — `@lp` reduced-motion only in `tokens.css` `@media` + `motion-reduce`, `framer-motion`.** cat K. `@lp Input` `motion.input`, `motion.p`, `transition`. reduced-motion coverage **not verified.** sev **Minor-Major**.

### 2.6 Carried-over verified `/teacher/settings` facts + `@lp`

- **D-17 — `@lp` `@layer` + apps/web `@layer` ordering + `!important`.** cat G.
- **D-18 — `@lp` `focus-ring` + `outline:none`.** (folds D-03.)

### 2.7 `/teacher/settings`-specific + seeds + observed

- **D-19 — `/teacher/settings` identity mismatch vs `@lp`.** `.page` emerald vs `@lp` amber. (D-11.)
- **D-20 — `/teacher/settings` hard-coded hex + own tokens.**
- **D-21 — `@lp` shared `Input` used on auth pages?** **UNVERIFIED** which routes use `@lp Input` vs custom.

### Honest totals

- **I could not honestly reach 40 _verified_ distinct defects.** Above are **~20 with concrete evidence**, several folded, several **UNVERIFIED**.

**Real count this pass:** ~**18 distinct root-cause defects** (D-01..D-18) with **~30+ affected instances**; several items marked UNVERIFIED. **NOT 40.** No padding, no splitting, no taste.

> ⚠️ **Revised 2026-12-05 (final measured pass, §13):** this count is **superseded**. Several of these were false positives (selection computed style, transition t=0 readings, gradient backgrounds, sibling-thumb compositing). The verified apps/web defect count after measurement is **4** (N-01…N-04) + 1 shared-package static issue + 1 unverified risk. Read **§13.5** before quoting the 18.

---

## 3. Top root causes (suggested order)

1. **No `::selection` + no `:-webkit-autofill` + `outline:none` + `color-scheme:dark` + `-webkit-text-fill-color` interactions** → input text/caret/selection/autofill/focus risk (D-01,02,03,04).
2. **Token/identity non-uniformity + `@lp` tokens mismatch + hard-coded colors + `!important` + `@layer`** (D-11,12,13,17 + `@lp` undefined `--color-error-bg/--font-sans/--text-md` D-04).
3. **RTL physical props + no logical properties + directional icons** (D-05,06,07).
4. **Document-level horizontal overflow + `right==docW` + `textOverflow:clip` + no `min-width:0`** (D-08,09,10 + Seed3).
5. **Component inconsistency + shared `@lp Input` issues + random id + `motion` + `framer-motion` + `Math.random`** (D-03,14,15,16 + `@lp`).

---

## 4. Second pass + coverage notes

- **Second pass re-visited** `@lp` shared `Input`, `formfield`, `globals.css`, `@lp tokens`, `theme.ts`, `layout.tsx`, `Subjects`, `/login`, `/teacher/settings`, `Subjects`, `outline`, `selection`, `autofill`, `RTL`, `status`, `@layer`, `motion`.
- **What second pass adds vs first:** `@lp Input` `Math.random` id; `--color-error-bg`; `marginLeft`; physical padding; `outline:none`; `framer-motion`; `motion-reduce`; `@layer` ordering; `::selection` measured; `:-webkit-autofill` absence; `hasBgImage` contrast blind-spot.
- **Read line-by-line (not exhaustive on every byte of 380KB `globals.css`):** `globals.css`, `@lp tokens.css`, `@lp Input`, `@lp tokens`, `layout.tsx`, `theme.ts`, `theme-provider.tsx`, `Subjects.tsx`, `settings.module.css`, `courses.css`, `settings-utils`, `TeacherIcons`, `LogoutButton`, `TeacherCard`.
- **Full user journeys:** _Visitor_ landing→courses→teacher→register; _Student_ login→dashboard→lesson→assignment→exam→certificate; _Teacher_ login→dashboard→`/teacher/settings`→payments. **Read code; did NOT complete every live journey + state; seams/transitions/back-button/empty/error not fully measured.**
- **Cross-component comparison** (buttons/inputs/cards/badges/modals/tabs): inconsistent sizes/radii/states noted (D-12); not exhaustive.

## 5. Coverage matrix (honest)

**Routes:** enumerated all from `apps/web/app`. **Viewports:** measured ~992px only; **could not resize embedded tab**; 320/375/768/1024/1440 + 200% **not measured**; responsive CSS verified structurally. **Themes:** dark measured live + both read in code; light not fully measured. **Direction:** RTL live + LTR read; not all both. **States:** default measured; **loading/empty/error/disabled/focus/hover/validation/long-text/many/no-data not fully measured**; keyboard `outline` + `aria` read. **Reduced motion:** not toggled. **prefers-reduced-motion** + `@media` read.

**Cells not covered + why** = time + can't pixel-view + can't resize + can't trigger autofill/selection paint + can't run every state + `hasBgImage` contrast blind spot + seeded auth pages not all logged in.

## 6. What was NOT covered / could not verify

- Pixel rendering (no screenshots viewable); `::selection`/`:-webkit-autofill` painting; contrast where `background-image`/gradient/image/overlay; `background` shorthand; real autofill.
- Full viewport/200%-zoom matrix; `prefers-reduced-motion` toggled; reduced-motion `framer-motion`.
- All states on all routes; full journeys; back-button; transitions; `/student` + `/teacher` pages not all logged-in-measured.
- Whether `@lp Input` is used on which routes; whether apps/web defines `--color-error-bg/--font-sans/--text-md`.
- Exhaustive enum-status renderers (Seed5 beyond `/teacher/settings`); exhaustive physical-RTL list; exact overflowing child (Seed3).
- `/teacher/finance` vs `/teacher/payments`; "anything else" routes re-scan.
- **Full second pass cannot prove a measured count of 40/20.**

## 7. Observations (taste / unmeasured — NOT counted as defects; max 10)

1. `@lp` identity (amber) vs SANAD brand naming in docs. 2. `@lp` `@layer` + apps/web `@layer`. 3. `.lp-*` naming density. 4. `Math.random` id smell. 5. `framer-motion` in shared `Input`. 6. `!important`. 7. `hasBgImage` contrast needs a pixel checker. 8. `::selection` unstyled. 9. `caret-color` unset. 10. `@lp` `--color-text-muted`.

## 8. Confirmation

**No code changed. Nothing committed. Nothing pushed. Nothing deployed. No dependencies. No schema/config. No app source edits. `git status`: only `docs/audits/design-audit-2026-12-04.md`.**

---

## 9. IMPROVEMENTS (separate; NOT defects; evidence-backed + SANAD-specific; honest count)

**Not padding. Only items with evidence + standards + not recycled defects.**

| ID   | Title                                                                       | Cat     | Where                                                         | Current (evidence)                                                                                                 | Proposed (2–4 lines)                                                                                                     | Benefit                                 | Effort | Risk | Needs backend | Priority | Conf |
| ---- | --------------------------------------------------------------------------- | ------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- | ------ | ---- | ------------- | -------- | ---- |
| I-01 | Add `::selection` + `:-webkit-autofill` + `caret-color` tokens              | A,G     | global `@lp`/apps tokens                                      | no `::selection`, no autofill; `caret-color` unset; `color-scheme:dark`                                            | `::selection{background:var(--emerald-soft);color:var(--ink)}`; `input:-webkit-autofill{...}`; `caret-color:var(--ink)`. | readable selection/autofill; WCAG 1.4.3 | S      | low  | no            | high     | high |
| I-02 | Unify `focus-visible` (drop `outline:none`)                                 | I       | `@lp Input`, globals, `.urlInput`, `.sc-input`, `.cat-search` | many `outline:none`                                                                                                | require `outline`/`box-shadow`; never remove; honor `:focus-visible`.                                                    | WCAG 2.4.7; keyboard                    | S      | low  | no            | high     | high |
| I-03 | `@lp Input`: logical props + stable id + token names + no `motion` on input | E,G,I,H | `@lp Input.tsx`                                               | `marginLeft/paddingLeft/right/left/right`, `Math.random`, `--color-error-bg/--font-sans/--text-md`, `motion.input` | `marginInlineStart`, `paddingInline*`, `useId`, correct tokens, plain `<input>`.                                         | RTL, SSR, correctness                   | S-M    | med  | no            | high     | high |
| I-04 | One shared token source (`@lp`==SANAD) + remove hard-coded                  | G       | `@lp` + apps/web                                              | amber vs emerald + per-section                                                                                     | alias `--color-action`→`--s-emerald`, reduce `!important`, document layering.                                            | identity 1.4.3                          | M      | med  | no            | high     | med  |
| I-05 | Fix horizontal overflow                                                     | C,D,L   | `/`,`#subjects`,`.lp-*`,`main`                                | `docScrollW1023>992`,`right==docW`                                                                                 | `min-width:0`,`overflow-wrap`,`max-width`, audit overflowing child.                                                      | WCAG 1.4.10                             | S-M    | low  | no            | high     | high |
| I-06 | `Subjects` CTA not clipped                                                  | C,F     | `Subjects.tsx`,`.lp-btn`                                      | seed3 + `textOverflow:clip`,`right==docW`,overflow                                                                 | `max-width`, `text-wrap`, padding-inline, check parent; verify pixel.                                                    | Seed3; clarity                          | S      | low  | no            | high     | med  |
| I-07 | `/teacher/settings` `--s-ink-faint` contrast check                          | A       | `.heroHint/.sideCaption/.copyHint/...`                        | `#6b7280` on `#faf7f2/#fff` ~4.5                                                                                   | verify; bump to `#4b5563`.                                                                                               | WCAG 1.4.3                              | S      | low  | no            | med      | med  |
| I-08 | `@lp` reduced-motion + `framer-motion`                                      | K       | `@lp Input`, globals `@media`                                 | `motion.*`, `transition`                                                                                           | ensure reduced-motion twins; honor.                                                                                      | WCAG 2.3.3                              | S      | low  | no            | med      | med  |
| I-09 | `@lp` focus-ring layering                                                   | I,G     | `@lp tokens @layer` + `.focus-ring` + `outline:none`          | ordering                                                                                                           | explicit `:focus-visible` high specificity; no `outline:none`.                                                           | reliable focus                          | S      | low  | no            | med      | med  |
| I-10 | Arabic typography check                                                     | F,E     | globals `@font`, `.lp-*`,`.sc-*`                              | Arabic font + line-height + diacritics                                                                             | verify `line-height`, diacritic clipping, fallback.                                                                      | readability                             | S      | low  | no            | med      | low  |
| I-11 | `status` everywhere uses a shared `StatusBadge` + translations + non-color  | H,E,G   | `@lp Badge`, `.statusChip`,...                                | seed5; raw `.status` risk                                                                                          | one `StatusBadge`, i18n, icon+text, no raw enum.                                                                         | seed5; a11y                             | M      | med  | no            | high     | med  |
| I-12 | `aria-describedby`/`aria-invalid` + `role=alert` + error-text contrast      | I,B     | `@lp Input`, apps/web forms                                   | `@lp` has; not all apps/web                                                                                        | persistent labels, `aria-*`, `dir` on LTR fields, autocomplete.                                                          | WCAG 1.3.1/3.3.1                        | S-M    | low  | no            | med      | med  |
| I-13 | `dir="ltr"` on phone/email/number fields + mixed-direction                  | E,F     | login, settings, payments                                     | `direction:ltr` partial (`.urlInput`); `dir=ltr` partial                                                           | `dir="ltr"`, `<bdi>`, `unicode-bidi`.                                                                                    | mixed text correctness                  | S      | low  | no            | med      | med  |
| I-14 | `next/font` for IBM Plex Arabic + no CLS                                    | J,F     | globals `@font`, no `next/font`                               | `@font-family` + `@font`...                                                                                        | `next/font` + `font-display`.                                                                                            | perf/CLS; Arabic                        | M      | med  | no            | med      | med  |
| I-15 | `next/image` dimensions + `sizes`                                           | J       | `next/image` + `<img>`                                        | `next/image`; dimension check not done                                                                             | width/height/`sizes`.                                                                                                    | CLS                                     | S-M    | low  | no            | med      | med  |
| I-16 | `/teacher/payments` vs `/teacher/finance` naming                            | L,H     | route                                                         | `/teacher/payments` only                                                                                           | verify IA; not a code issue.                                                                                             | clarity                                 | S      | low  | no            | low      | low  |
| I-17 | `text-overflow:ellipsis` + `title` on long values                           | C,F,E   | `.lp-btn`,`.rowValue`,`.rowMono`                              | `textOverflow:clip`,`.rowMono` ellipsis only                                                                       | `ellipsis` + `title`.                                                                                                    | readability                             | S      | low  | no            | med      | med  |
| I-18 | `@layer` order + `!important` reduction                                     | G       | globals/`@lp`                                                 | `@layer`, `!important`                                                                                             | `@layer order`, avoid `!important`.                                                                                      | maintainability                         | M      | med  | no            | low      | low  |
| I-19 | `globals.css` split                                                         | G,L     | `apps/web/app/globals.css` 380KB                              | single file                                                                                                        | split `@layer` files.                                                                                                    | maintainability                         | M      | med  | no            | low      | low  |
| I-20 | `aria-label`/`accessible name` on icon buttons + `svg aria-hidden`          | I       | icons, `@lp Icon`,`TeacherIcons`                              | `base(aria-hidden)`; icon buttons + `@lp` `marginLeft`...                                                          | `aria-label`, `aria-hidden`.                                                                                             | WCAG 1.1.1/4.1.2                        | S      | low  | no            | med      | med  |

**Real improvement count: 20** (I-01..I-20), all evidence-backed + SANAD-specific + not recycled defects.

### Quick wins (5 best impact/effort)

**I-01** (selection/autofill/caret), **I-02** (focus), **I-03** (`@lp Input` RTL+id+tokens+no-motion), **I-05** (overflow), **I-06** (Subjects CTA).

### Needs decision from Omar

- I-04 (unify `@lp`==SANAD identity), I-16 (`/teacher/payments` IA), I-19 (split `globals.css`), I-11 (shared `StatusBadge`), and any improvement that changes product behavior/identity or needs backend work. **None marked "NEEDS BACKEND" in my list, but re-verify.**

---

## 10. What still needs verifying

See §6. Plus: `@lp` `--color-error-bg/--font-sans/--text-md`; `@lp Input` usage sites; `::selection`/`:-webkit-autofill` pixel; `hasBgImage` contrast; reduced-motion; full matrix; `@layer` order; `@lp` `@layer base` + apps/web `@layer`.

## 11. File & folder paths

- **Report:** `docs/audits/design-audit-2026-12-04.md`.
- **Screenshot folder (outside repo):** _not created; screenshots not used (cannot view pixels)._ (Intended temp path `C:\Users\pc\AppData\Local\Temp\opencode\sanad-audit-shots`.)
- **No app code touched.**

---

# APPENDIX: STATIC EVIDENCE SNAPPETS

- `@lp tokens.css`: `--color-primary-500:#ff9900`,`--color-action/focus/brand:#ff9900`,`--color-text-primary:#171717`,`--color-bg-primary:#fff`, `@layer base`, `[dir=rtl]`, `:focus-visible outline 2px solid var(--color-primary-500)`, `@media prefers-reduced-motion`, no `::selection`, no `:-webkit-autofill`, `@color-scheme` set by app.
- `@lp Input.tsx`: `color:var(--color-text-primary)`,`backgroundColor:var(--color-bg-primary)`,`outline:none`,`marginLeft`,`paddingLeft/Right`,`left/right`,`id=...Math.random()`,`--color-error-bg`,`--font-sans`,`--text-md`,`motion.input`,`motion.p`,`framer-motion`.
- `apps/web/app/globals.css`: `html[data-theme="dark"|"light"]`, `@layer`, `!important`, `outline:none`×N, physical props, `.lp-*`,`.sc-*`,`.st-*`,`.cat-*`,`.checkout-*`,`.ts-*`,`.ed-*`,`.teacher-*`,`.lp-maker-name` `-webkit-text-fill-color:transparent` + `background-clip:text`.
- `apps/web/app/teacher/settings/settings.module.css` `.page` Light Papyrus+Emerald.
- `apps/web/app/teacher/settings/settings-utils.ts` `tenantStatusLabel`.
- `apps/web/app/layout.tsx` `dangerouslySetInnerHTML THEME_INIT_SCRIPT`, `data-theme`,`dir`,`lang`.
- `apps/web/app/lib/theme.ts`.
- `apps/web/app/components/landing/Subjects.tsx`.

**Note re mission context:** Next.js **15.5.29** (not 16); **no Tailwind**; see §0.2.

**End of audit.**

---

## 12. DEEP-DIVE ADDENDUM (second-pass UNVERIFIED items; 2026-12-05; read-only; still audit-only)

Re-investigated every item previously marked UNVERIFIED. **Same honesty: no pixels; can't trigger real autofill; can't toggle OS `prefers-reduced-motion`; can't resize embedded viewport; `window.resizeTo` no-op; contrast can't composite `background-image`.** No code changed. **Existing defect/improvement counts NOT inflated**; refines confidence.

### 12.1 `::selection` (was UNVERIFIED-pixel)

- **STATIC:** no `::selection` / `::-moz-selection` rule anywhere in `apps/web`.
- **MEASURED re-check:** `getComputedStyle(el,'::selection')`. `background-color` = `rgba(0,0,0,0)`, `color` = text color (input `rgb(11,13,16)` on `/login`; body `rgb(42,47,55)` on `/`). `color-scheme` = `dark`.
- **Conclusion:** selection has **no visible background**; selected text isn't distinguished. **Cannot pixel-view, but computed + no-rule + transparent-bg strongly indicates invisible selection.** (D-01 stands, conf high.) **Still cannot claim pixel-rendering proof.**

### 12.2 `:-webkit-autofill` (was UNVERIFIED-pixel)

- **STATIC:** `apps/web` `webkit-autofill|autofill` → **none**. No `:-webkit-autofill` reset for `color`/`-webkit-text-fill-color`/`background`/`caret-color`. `color-scheme:dark`.
- **MEASURED:** synthetic probe on empty input returns empty `:-webkit-autofill`; **could not trigger real browser autofill** in this embedded tab.
- **Conclusion:** **no override; risk remains; pixel rendering NOT verified.** (D-02 stands, conf medium.)

### 12.3 `@lp` `Input` token names (was UNVERIFIED)

- **`@lp design-system/tokens.css`:** `--color-error-bg` → **absent** (has `--color-status-error-bg`, `--color-error`); `--font-sans` (non-`-arabic/-latin`) → **absent** (has `--font-sans-arabic`, `--font-sans-latin`, `--font-mono-*`); `--text-md` → **absent** (has `--text-body-*`, `--text-ui-*`, `--text-h*`, `--text-display-*`); `--color-text-primary`, `--color-bg-primary`, `--color-border-main`, `--color-text-muted`, `--color-error`, `--radius-md`, `--motion-fast`, `--ease-standard` → present.
- **apps/web globals.css:** does **not** define `--color-error-bg`; apps/web has its own tokens.
- **`@lp Input.tsx`:** `boxShadow: error ? '0 0 0 2px var(--color-error-bg)'` → **undefined → invalid `box-shadow`**; `fontFamily: 'var(--font-sans)'` → **undefined → inherit** (no `@lp` fallback); `fontSize: 'var(--text-md)'` in `baseStyles` then **overridden** by `sizeStyles[size].fontSize`.
- **Reachability:** **`@lp Input` is NOT rendered in `apps/web`** — only `LangSwitch` is imported from `@lp/design-system`. **STATIC defect on the shared package, not a proven current apps/web rendering defect.** (D-04 stands, scope clarified.)

### 12.4 `@layer` order (was UNVERIFIED)

- **`@lp tokens.css`:** `@layer base { }`, `@layer components { }`, `@layer utilities { }`. **No explicit `@layer a, b, c;` order statement.** `@lp` `:focus-visible`, `.focus-ring`, `.motion-reduce`, reduced-motion inside `@layer`.
- **apps/web:** `apps/web/app/globals.css` **NOT `@layer`** (no `@layer` token); `layout.tsx` `@import '@lp/design-system/tokens.css'; @import './globals.css'`.
- **Cascade implication (not fully measured):** **unlayered apps/web rules override `@lp` `@layer base`/`components`** regardless of order; `@lp` `@layer components/utilities` vs apps/web unlayered; `!important` both sides. **Can't fully verify computed cascade per element.** (refines D-17.)

### 12.5 `hasBgImage` contrast (was UNVERIFIED)

- **My contrast estimator** composites `backgroundColor` + `opacity` up ancestors but **not `background-image`/`linear-gradient`/image/overlay/`box-shadow`.**
- **Elements flagged `hasBgImage:true`** (e.g. `.lp-btn-primary`, `دخول`, demo-login buttons with `background-image: linear-gradient(...)`, `.lp-maker-name` `background-clip:text` + `-webkit-text-fill-color:transparent` + `color:transparent` + gradient) are **UNVERIFIED, not auto-defects.** `.lp-maker-name` gradient-text is **legitimate**.
- **Can't compute real rendered pixel; can't claim contrast pass/fail on gradients.**

### 12.6 `prefers-reduced-motion` (was UNVERIFIED)

- **Can't toggle OS/browser `prefers-reduced-motion`.** `matchMedia('(prefers-reduced-motion: reduce)').matches` = **false**.
- **STATIC presence:** `apps/web/app/globals.css` `@media (prefers-reduced-motion: reduce)` ×8; `@lp tokens.css` `@media prefers-reduced-motion` + `.motion-reduce`; `@lp Input` `motion.input`/`motion.p` + `framer-motion`; apps/web `Reveal`, `GlowCard`, `UnveilCta`, `motion-*`.
- **Can't verify runtime reduced-twin behavior** (`framer-motion` honoring reduced-motion, animation still running, `scroll-behavior`, etc.). (D-16 stands.)

### 12.7 Full matrix / 200% zoom / viewports (was UNVERIFIED)

- **`window.resizeTo` no-op** in embedded tab; **can't set 320/375/768/1024/1440**; **can't real 200% browser zoom.**
- **CSS `document.body.style.zoom='2'`** then measured: `zoom=2`, `innerWidth=1000`, `clientWidth=984`, `scrollWidth=998`, reset; **can't measure readability/contrast at real zoom.**
- **Honestly NOT a full matrix.** Responsive structure verified: `@media`, `min-width:0`, `minmax(0,1fr)`, `clamp`, `flex-wrap`, `overflow-x`, `box-sizing`, `max-width`, `margin-inline`, logical props partly; `@lp` `--bp-*`. **Viewport rows of matrix remain uncovered.** (see §5.)

### 12.8 Enum / raw status leakage EVERYWHERE (seed 5 deepened)

- **`PROVISIONING`, `SUSPENDED`, `GRACE_PERIOD`, `ARCHIVED`:** `/teacher/settings` `tenantStatusLabel` **translated + `data-status` + Unknown fallback + tests**; `PROVISIONING/GRACE_PERIOD` not elsewhere; not raw-shown.
- **`ARCHIVED`, `UNPUBLISHED`, `TIMED_OUT`, `CANCELLED`, `REVOKED`, `SUSPENDED`, `ACTIVE`, `DRAFT`, `PUBLISHED`, `GRADED`, `SUBMITTED`, `IN_PROGRESS`, `RETURNED`, `ISSUED` etc.:** found **in translation maps** (`مؤرشف`, `غير منشور`, `ملغي`, `ملغاة`, `موقوف`, `انتهى الوقت`, `سارية`, `نشطة`, `منتحب`, `محفوظ`, `قيد المعالجة`, `بانتظار`, `مصححة`, `مسلم`, `مرتجع`, `صادرة`, `ملغاة`, ...), in logic (`===`, `data-*`), and `@lp` `Badge`/`datadisplay`. **Raw `.status` rendering not fully excluded; not pixel-verified.**
- **Conclusion:** `/teacher/settings` exemplary; **cannot prove no raw enum leak across every route.** (seed 5 stays PARTIAL.)

### 12.9 Seed 3 child (was UNVERIFIED)

- **Could not isolate exact overflowing child; result UNSTABLE:** one `#subjects` reading `document.documentElement.scrollWidth=1023 > clientWidth=992`, `<main> scrollW=1023`, then **clean re-measures `scrollWidth=992==clientWidth`, `count=0`, no overflowing element.**
- **`.lp-btn-secondary` `scrollW==clientW`, `scrollH==clientH`, `overflow:visible`, no `max*`, no `clipPath`, `textOverflow:clip`, `whiteSpace:normal`, `right==docW`.** Possible `Reveal` `transform`/`GlowCard` **transient** overflow or scrollbar/innerWidth effect; **`<main>` `overflow:visible`.**
- **Seed 3 remains CONFIRMED at seed level + previously measured `docScrollW=1023`, but exact child + pixel-clip NOT verifiable here.** (D-08/D-10.)

### 12.10 Honest revision

No new counts added. Several UNVERIFIED items are now **STATIC-confirmed** (no `::selection`, no `:-webkit-autofill`, `@lp` undefined tokens, `@lp` unused, `@layer` ordering, reduced-motion presence) or **MEASURED-partially** (selection computed, `@lp` tokens presence/absence, `@layer`, zoom-2 geometry, reduced `matches`, no-overflow re-measure, enum scan), while **pixel rendering, real autofill, OS reduced-motion, full matrix, exact Seed-3 child, `hasBgImage` contrast, `@lp` `@layer` computed cascade, exhaustive raw-enum** remain **honestly UNVERIFIED.** Nothing implemented. No code changed. Nothing committed/pushed/deployed.

## Confirmation (deep dive)

**No code changed. Nothing committed. Nothing pushed. Nothing deployed. No dependencies. Only `docs/audits/design-audit-2026-12-04.md` (appended §12). `git status` shows no app changes.**

**End of audit + deep dive.**

---

## 13. FINAL MEASURED PASS — corrections, closures, and new confirmed defects (2026-12-05)

**Still AUDIT ONLY.** No code/CSS/token/config/test changes, no commits, no push, no deploy, no dependencies, no backend/DB/API changes. This section **supersedes** §12 wherever they disagree and replaces the defect count in §2/§12.10.

### 13.1 Environment & method (read before the numbers)

- **Stack restarted for this pass:** Docker Desktop → `learning-platform-db` + `learning-platform-redis` healthy; API `node apps/api/dist/src/main.js` from repo root with `.env.local`; startup log **`DB runtime role: app_user (superuser=off)`** (FORCE RLS active); `/api/health` **200**; web `next start -p 3001` (production build, Next 15.5.29), proxy target `http://localhost:3002`.
- **Auth used:** seeded student `01000000002` (documented demo credentials) → login measured working → `/student`. The documented demo teacher `01000000001` **no longer exists in the local DB**, so teacher authenticated routes could **not** be re-measured this pass (see N-02 and §13.6). No credential values are printed here.
- **Hidden-tab caveat (critical for honesty):** the embedded tab reported `document.visibilityState === "hidden"`. CSS transitions and rAF-driven entrance animations **do not advance**; `getComputedStyle` returns t=0 values for transitioned properties. This invalidated several earlier readings (focus ring appeared unapplied; opacity-animated text looked 1:1; the label float looked static). Mitigation used for every number below:
  1. inject `*{animation:none!important;transition:none!important}` before measuring;
  2. wait ≥1.2–1.8 s for client fetches;
  3. exclude elements with computed `opacity < 0.5`;
  4. exclude any element with a `background-image` anywhere in its ancestor chain;
  5. verify stateful widgets by direct inspection (the language-switch thumb is a **sibling**, so ancestor-only background compositing is wrong for it).
- Still no pixels/screenshots; still cannot resize the viewport or trigger real autofill/OS reduced-motion/200% zoom.

### 13.2 Corrections to earlier claims

**13.2.1 D-01 `::selection` — WITHDRAWN as a defect** (supersedes §12.1 "D-01 stands").
`getComputedStyle(el, "::selection")` in Chromium does **not** expose the UA default selection painting. With no author rule, the UA paints its default `Highlight`/`HighlightText`. The measured `rgba(0,0,0,0)` is **not evidence** of an invisible selection. Unstyled selection remains a legitimate improvement (I-01), not a verified defect.

**13.2.2 D-02 `:-webkit-autofill` — risk only, not counted.**
No `:-webkit-autofill` rule anywhere in `apps/web`; real browser autofill could not be triggered in the hidden tab. Stays **UNVERIFIED-AT-RUNTIME** (medium confidence risk), not a verified defect.

**13.2.3 D-03 focus replacement — WITHDRAWN as a defect** (correction).
Measured after forcing transitions off:

- links/buttons: `outline: rgb(4,120,87) solid 2px`, `:focus-visible` matches;
- `.lp-float input:focus`: `border-color: rgb(4,120,87)` + `box-shadow: rgba(4,120,87,0.12) 0 0 0 3px` (the `outline:none` is an intentional replacement);
- `.sc-input:focus`, `.checkout-input:focus`, `.cat-search input:focus`, `.urlInput:focus`, `.lc-cinema-frame:focus-visible`, `.tx-search input:focus`, `.st-search input:focus` all have border/background/box-shadow replacements.
  **No `outline:none` site without a replacement was found in `apps/web`.** Caveat kept as improvement only: the 12%-opacity 3px ring is faint; the 1px border-color change carries the indicator. `@lp Input` `outline:none` is package-static (not rendered in apps/web).

**13.2.4 D-04/D-05/D-14/D-15 (`@lp` Input) — static package issues, zero current apps/web rendering impact.**
`@lp Input` is **not imported/rendered** in `apps/web` (only `LangSwitch` is). `--color-error-bg`, `--font-sans`, `--text-md` are absent from `@lp tokens.css` **and** apps/web globals. Count as **1 shared-package static issue**, not an apps/web visual defect.

**13.2.5 D-06 physical RTL props — downgraded to partial observation.**
Not exhaustively enumerated; `globals.css` also uses logical properties (`inset-inline-*`, `margin-inline`, `padding-inline`) extensively; LTR English rendered with **0 overflow** on the measured routes. No measured RTL breakage attributable to physical props. Keep as code-hygiene improvement (I-04/I-13).

**13.2.6 D-07 directional arrows — WITHDRAWN.**
`←` in the Arabic copy ("استكشف كورسات المادة ←") points in the RTL reading direction; the English copy uses `→`. Direction-correct.

**13.2.7 D-08/D-09/D-10 Seed 3 — NOT REPRODUCED in settled state at ~992px** (major correction).

- With entrance animations frozen at t=0 (hidden tab): document `scrollWidth=1023` vs `clientWidth=992` (**+31px**). Overflowing nodes: `ARTICLE.lp-glass` at `left:-31` whose **parent `DIV` has a computed `transform`** (entrance animation), a decorative `DIV` containing "ع" at `right:1052` **clipped by its own `SECTION{overflow:hidden}`**, and a `TEXTAREA` at `left:-5`.
- In settled state (clean re-measures; animations/transitions forced off; client data loaded): `scrollWidth === clientWidth === 992`, overflowing-element count **0**, and the Subjects CTA (`.lp-btn-secondary`) fits — `right == docW`, `scrollW == clientW`, no `max-width`, `white-space: normal`.
- **Conclusion:** the 31px overflow is an **animation-initial-state artifact**, not a static layout defect; the "clipped CTA" is **not reproducible at 992px** in this build. **Seed 3 remains OPEN for 320/375px** (viewport cannot be resized here) — the transform-driven overflow lead is documented for that test.

**13.2.8 `hasBgImage` contrast — CLOSED by math for every measured gradient** (color stops read from code; no pixels needed):

| Surface           | Gradient                                                                                     | White text contrast | Verdict |
| ----------------- | -------------------------------------------------------------------------------------------- | ------------------- | ------- |
| Login submit      | `#065f46 → #0b3b5b` (`linear-gradient(135deg, var(--color-action-strong) 0%, #0B3B5B 130%)`) | **7.68 → 11.73**    | PASS    |
| Demo student      | `#047857 → #065f46`                                                                          | **5.48 → 7.68**     | PASS    |
| Demo teacher      | `#14171c → #0b0d10`                                                                          | **17.96 → 19.46**   | PASS    |
| `.lp-btn-primary` | solid `#065f46`                                                                              | **7.68**            | PASS    |

`.lp-maker-name` gradient text stays decorative-only (not body text).

**13.2.9 D-17 `@layer` — refined, not a visual defect.**
`@lp` defines `@layer base/components/utilities` with no explicit order statement (order = first appearance); `apps/web/app/globals.css` is entirely **unlayered**, so unlayered rules win over all `@lp` layers regardless of order. Maintainability/fragility only (I-18).

**13.2.10 D-16 reduced motion — presence confirmed, runtime UNVERIFIED.**
`@media (prefers-reduced-motion: reduce)` ×8 in globals; `@lp` `.motion-reduce` + media block; framer-motion usage in `@lp Input`. OS setting cannot be toggled (`matchMedia(...).matches === false`). Not counted.

**13.2.11 D-11/D-12/D-13 identity/token non-uniformity — refined to 1 static consistency issue.**
Real at code level (`@lp` base amber `#ff9900`; apps/web emerald/papyrus; per-section token scopes; hard-coded hex), but `@lp`'s only consumer in `apps/web` is `LangSwitch` (self-styled), so user-visible impact is limited. Keep as **1 static consistency defect** + improvement I-04 — not multiple counted defects.

### 13.3 NEW confirmed defects (the only new counted items)

**N-01 — Inactive language option fails contrast in both themes** — **Major**, category A.

- Routes: every page with the top bar (measured `/student`, `/login`); selector `span.sd-lang-switch [role=group] button` (inactive option) / landing `LangSwitch`.
- **MEASURED (dark):** inactive label `color: rgb(154,161,172)` (`#9aa1ac`); group surface `rgba(255,255,255,0.4)` over the dark bar (`nav` bg `rgba(255,255,255,0.03)`); active thumb `rgb(255,255,255)` sits **only under the active button**. Effective surface behind the inactive label ≈ `rgb(107,107,107)` → **2.05:1**.
- **MEASURED (light):** same label over `rgb(252,250,247)`–`rgb(253,252,249)` → **2.50–2.54:1**.
- WCAG **1.4.3** requires 4.5:1 (16px / 12.5px text). Fix: inactive label `#4b5563`/`#5b6270` on light and a lighter neutral on dark, or an opaque group surface. Confidence: **high** (colors measured; thumb verified as a sibling, not an ancestor).

**N-02 — Demo teacher access is broken and shows stale credentials** — **Major**, category H/L.

- Route `/login` (same `DemoAccess` component on `/demo`), button "ادخل كمعلم تجريبي".
- **MEASURED:** click → stays on `/login`, alert **"تعذر الدخول التجريبي — جرّب مرة أخرى"**.
- Root cause: `apps/web/app/lib/demo.ts` `DEMO_ACCOUNTS.teacher` defaults `01000000001` / `Joker-Arabic#2026`; the local DB has **no** `01000000001` user (teachers present: `01017930036`, `01031526003`, `01111701911`, `01156245502`). The manual `<details>` shows the same non-working values.
- Student demo (`01000000002` / documented password) **works** (measured → `/student`). Fix: point `NEXT_PUBLIC_DEMO_TEACHER_*`/seed at a working account, or hide the teacher demo entry until it works. Confidence: **high**.

**N-03 — Landing heading levels skip** — **Minor**, category F/I.

- Route `/`; **MEASURED**: `h1` (hero) → `h3` ("اختر كورسك") with no intervening `h2`; 2 skip transitions among 72 headings. WCAG 1.3.1 (best practice) / 2.4.6. Fix: promote section subheads to `h2` (or demote to non-heading) so levels nest. Confidence: **high** (DOM).

**N-04 — Auth inputs have no programmatic accessible name** — **Major**, category B/I.

- Routes `/login`, `/signup`; **MEASURED** fields: no `id`, no `aria-label`, no `aria-labelledby`, no `aria-describedby`, `labels.length === 0`, `placeholder=" "` (a single space).
- Markup (`apps/web/app/login/page.tsx` ~L160–173, ~L176–185): `<div className="lp-float"><input …/><label>الهاتف</label></div>` — the `<label>` is a **following sibling with no `for`**; the visual floating label is not programmatically associated. Screen readers announce an unnamed edit field.
- WCAG **1.3.1 / 3.3.2 / 4.1.2**. Fix: `useId()` + `htmlFor`/`id` (or `aria-label`). Positive: login phone `dir="ltr"` + `autocomplete="username"`; signup `given-name`/`family-name`/`new-password`; the teacher-space `<select>` on `/signup` **is** associated. Confidence: **high**.

### 13.4 Verified clean (positive evidence, same method)

| Area                  | Routes measured                                                                                                                                                                                    | Result                                                                                                                          |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Public, dark RTL ~992 | `/`, `/courses`, `/teachers`, `/teachers/saleh-hussein`, `/login`, `/signup`, `/demo`, `/certificates/verify/INVALID-CODE`, `/this-route-does-not-exist`                                           | **0** horizontal overflow, **0** raw enum tokens in visible text                                                                |
| Student, dark RTL     | `/student`, `/student/courses`, `/student/courses/[id]`, `/student/lessons/[id]`, `/student/assignments`, `/student/assignments/[id]`, `/student/exams`, `/student/exams/[id]`, `/student/profile` | **0** overflow, **0** raw enum leakage, no low-contrast text/inputs once gradient/opacity artifacts are excluded                |
| Light theme (settled) | `/student`, course, lesson                                                                                                                                                                         | **0** overflow (public light sweep was not conclusive for `/` — entrance transforms frozen; dark settled `/` re-measured **0**) |
| LTR English           | `/login` switch → `dir=ltr`, `lang=en`, English copy, **0** overflow; persisted to `/student` (`sanad-lang=en`), **0** overflow; restored `ar`/`rtl`                                               | works                                                                                                                           |
| Focus                 | buttons/links 2px `rgb(4,120,87)` outline; inputs border+ring replacement (13.2.3)                                                                                                                 | no un-replaced `outline:none` in apps/web                                                                                       |
| a11y basics           | `/`, `/courses`, `/login`, `/signup`, `/student`                                                                                                                                                   | no missing `alt`; no visible unnamed buttons/links; single `h1` (unnamed **inputs**: see N-04)                                  |
| Console               | console API returned 0 captured entries (cleared by navigation)                                                                                                                                    | **no console-error evidence either way** — not claiming zero errors                                                             |

### 13.5 Revised honest counts (supersedes §2/§12.10)

- **Verified apps/web design defects: 4** — **N-01** (Major, contrast), **N-02** (Major, broken demo teacher), **N-03** (Minor, headings), **N-04** (Major, accessible names).
- **Shared-package static issue: 1** (`@lp Input` undefined tokens + physical props + `Math.random` id — not rendered in apps/web).
- **Unverified risk: 1** (`:-webkit-autofill`, D-02).
- **Withdrawn after measurement:** D-01, D-03, D-07, D-08/D-09/D-10 (Seed 3 not reproduced at 992 settled).
- **Downgraded to observations/improvements:** D-06, D-11/D-12/D-13, D-16, D-17.
- The earlier "~18 root causes" was **inflated by false positives** (selection computed style, transition t=0 readings, gradient backgrounds, sibling-thumb compositing). The honest verified count is **4**, with Seed 3 still open for mobile.
- **Improvements:** 20 remain (I-01…I-20). I-01/I-02 keep value as improvements, not defects; I-05/I-06 become mobile-verification items.

### 13.6 Remaining unverified + exact test plan

1. **Teacher authenticated routes** — not measured this pass (demo teacher broken; real password rotated, not printed). Static findings only; the earlier `/teacher/settings` measurements (pills 44/34/26, `.urlInput` 48, no overflow, focus ring) stand from the prior session. _Close by:_ restore a working seeded teacher login and repeat the §13.4 sweep.
2. **Seed 3 at 320/375px** — needs a viewport-capable browser. _Close by:_ DevTools responsive mode at 320/375, scroll to `#subjects`, check `scrollWidth` and the CTA rect.
3. **Autofill painting** — needs a real profile with saved credentials.
4. **Reduced motion** — OS/browser setting toggle.
5. **200% zoom** — real browser zoom (CSS `zoom` is not equivalent).
6. **Hover/active/disabled/loading/error/empty states** — hidden tab freezes transitions; needs a visible tab.
7. **`@lp Input` runtime** — unused in apps/web.

### 13.7 Confirmation

**No code changed. Nothing committed. Nothing pushed. Nothing deployed. No dependencies. No backend/DB/API changes.** Only this report was edited (appended §13 + one pointer line in §2). `git status` shows no app changes; the only new path is `docs/audits/design-audit-2026-12-04.md`.

**End of final measured pass.**

---

## Fix log - 2026-12-05 (N-01, N-03, N-04 + autofill investigation)

This section is appended after the audit pass. It does not rewrite §13; it records what was fixed, what was measured after the fix, and what remains unverified. Scope was **apps/web only**: no new dependencies, no new colours outside existing tokens, no backend/schema/migration/seed/credential changes.

**Environment:** local production build (`next start`, `:3001`) + local API (`:3002`); browser viewport **792 CSS px** (the session could not resize it); themes dark/light; languages ar/en. Heading and overflow scans count **visible** elements only and exclude Next.js's hidden Suspense fallback (`div#S:0[hidden]`), which duplicates the page in server HTML.

| Item                                | Status                                    | After-fix evidence                                                                                                                                                                                              |
| ----------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **N-01** inactive language contrast | **Fixed (measured)**                      | Before **2.05:1** dark / **2.50-2.54:1** light -> after **>=5.88:1** on every measured surface; dark student dock **16.81:1**; active text **19.46:1**; 2px inset active rule present                           |
| **N-03** landing heading skip       | **Fixed (measured)**                      | `/` before: `h1 -> h3` plus a second skip among 72 headings -> after: **0 skips** among **37 visible headings**, **1 h1**; levels `1232333223233333323333323344443233222`                                       |
| **N-04** auth accessible names      | **Fixed (DOM-verified)**                  | **6/6** auth inputs now have `id` + matching `label[for]` (2 login, 4 signup); the signup teacher-space `<select>` was already associated                                                                       |
| **Invisible typed text**            | **Not reproduced; defensive guard added** | Typed text visible in every tested state; input text contrast **18.61:1**; autofill could not be triggered (`autofilled:false`); scoped `:-webkit-autofill` guard added, real autofill pixels remain unverified |

### N-01 - inactive language option contrast

**Before (audit §13.3):** inactive label `#9aa1ac` on the effective dark surface `rgb(107,107,107)` = **2.05:1**; same label over the light pill = **2.50-2.54:1**. The white active thumb was only **1.04:1** against the light pill, so active/inactive was effectively colour-only.

**After (measured):**

| Context             | Inactive                                            | Active      | Non-colour cue                                     |
| ------------------- | --------------------------------------------------- | ----------- | -------------------------------------------------- |
| Landing `/` dark    | **5.89:1**                                          | **19.46:1** | `box-shadow: rgb(11,13,16) 0px -2px 0px 0px inset` |
| Landing `/` light   | **5.88:1**                                          | **19.46:1** | same 2px inset rule                                |
| `/login` dark ar/en | **5.89:1**                                          | **19.46:1** | same 2px inset rule                                |
| Student dock dark   | **16.81:1** (`rgb(250,247,242)` on `rgb(20,23,28)`) | **19.46:1** | 2px bar present; thumb/group **17.96:1**           |
| Student dock light  | **6.05:1**                                          | **19.46:1** | 2px bar present                                    |

**Implementation:** `LanguageSwitcher` now carries `lp-lang-switch`; `apps/web/app/globals.css` overrides the shared `LangSwitch` inline fallback with `--ink-500` for inactive, adds the 2px inset active rule (`currentColor`, not a new colour), and gives the dark student dock/drawer an **opaque** `--ink-900` surface (`--ink-700` border/hover, `--paper-50` inactive). The active option is distinguishable without colour by the 2px bar and `aria-pressed`, not by colour alone. `packages/design-system` was not edited.

### N-03 - landing heading skip

**Before (audit §13.3):** `/` had `h1` (hero) -> `h3` ("رحلة سند") with no intervening `h2`; 2 skip transitions among 72 headings.

**After:** the `JourneyMap` section eyebrow changed from `<p className="lp-eyebrow">` to `<h2 className="lp-eyebrow">` with the same class and margins, so visual size/spacing is unchanged. Visible-only scan: **37 headings, 1 h1, 0 skips**; levels `1232333223233333323333323344443233222`. The raw audit count of 72 included the hidden Suspense copy, so the honest comparison is the skip count, not the total. All **9 public routes** re-scanned: **0 heading skips** on every route.

### N-04 - auth inputs have programmatic names

**Before (audit §13.3):** all 6 auth inputs had no `id`, no `aria-label`, no `aria-labelledby`/`aria-describedby`, `labels.length === 0`, and `placeholder=" "` (a single space).

**After:** `useId()` + `htmlFor`/`id` on every field:

- `/login`: phone, password.
- `/signup` step 1: first name, last name.
- `/signup` step 2: phone, password.

DOM association verified **6/6** in dark Arabic and light English; each visible `<label>` now has a matching `for`/`id`, so the accessible name is programmatic and not the placeholder. The signup teacher-space `<select>` was already associated and was not changed. The `.lp-float` markup/classes are unchanged; no CSS change to the existing focus treatment (border `#047857` + ring), the phone input remains `dir="ltr"`, and RTL/LTR copy is unchanged.

### Invisible typed text - reproduce-first result

Tested `/login` and `/signup` in dark/light x ar/en, including both signup steps, with typed dummy values (no credentials printed).

- Typed text was **visible in every tested state**; input text contrast measured **18.61:1**.
- `-webkit-text-fill-color` was **not transparent** on any auth input. The only `-webkit-text-fill-color: transparent` in `apps/web` is `.lp-maker-name`, which is not an input.
- Real autofill could not be triggered in this session (`autofilled:false` in every state), so autofill pixels remain **unverified**.

The only plausible in-repo mechanism is `theme-provider` setting `color-scheme: dark` globally in the dark theme while the auth pages are light islands with no `:-webkit-autofill` override; Chromium can then paint a dark autofill surface. A scoped `.lp-float input:-webkit-autofill` guard was added: `--paper-50` inset surface, `--ink-950` fill/caret, existing focus ring preserved. This is a **defensive** guard, not a confirmed root-cause fix. If the invisibility persists with a real saved profile, it needs a real autofill profile and likely lies outside `apps/web` CSS.

### Validation

- `pnpm --filter web test`: **16 files, 215/215 tests passed**, `EXIT=0`.
- `pnpm --filter web build`: `EXIT=0` (twice, before the final validation).
- `pnpm build` (root): **4/4 tasks successful** (3 cached), `EXIT=0`.
- Heading order: **9/9 public routes, 0 skips**; `/` 37 visible headings, 1 h1, 0 skips.
- Overflow: **9/9 student routes, 0 px**; **8/9 public routes, 0 px**. `/` at the available **792px** viewport still shows **25px** overflow from pre-existing, untouched elements (`ARTICLE.lp-glass`, left -25; SanadLab `TEXTAREA`, left -5). The audit measured **0** at 992px; this session could not resize to 992px, so this is not claimed as a regression from these edits.
- Accessible names: **6/6** auth inputs, labels present in both languages.
- Contrast: numbers in the N-01 table above.
- Observation (not counted, not fixed): student pages exposed **0 visible heading elements** in this pass; the audit's earlier "single h1" on `/student` appears to have been the hidden Suspense fallback. This is a pre-existing semantic gap, not an N-03 skip, and is outside this fix scope.

### Limitations / not verified

- Teacher authenticated routes were not measured (N-02 remains out of scope; the demo teacher account is still broken).
- Real autofill painting, 320/375px widths, 200% zoom, hover/active/disabled/loading states, and OS reduced-motion could not be tested in this session.
- The `/` 992px overflow comparison could not be re-run; only the 792px measurement is available.
- Student pages have no visible semantic headings (observation above); no heading-order claim is made for them.

### Files changed (uncommitted)

- `apps/web/app/components/landing/i18n.tsx`
- `apps/web/app/components/landing/JourneyMap.tsx`
- `apps/web/app/globals.css`
- `apps/web/app/login/page.tsx`
- `apps/web/app/signup/page.tsx`
- `docs/audits/design-audit-2026-12-04.md` (this appended section)

No `packages/design-system` edit, no new dependency, no new colour outside tokens, no schema/migration/seed/credential change. A demo-student login was used for measurement (normal auth session side effects); no schema/migration/seed/credential changes were made.

### Status and separate live-502 note

The audit fixes above are **local and uncommitted**; they were **not pushed or deployed**. §13.7 remains the record of the audit pass; this section records the later fix pass.

Separate operational incident, not part of N-01/N-03/N-04: the live Vercel `/api/health` returned **502** because the Cloudflare quick tunnel was down. A new tunnel was started (`https://watson-dana-drilling-south.trycloudflare.com`), the `apps/web/next.config.mjs` fallback was updated, commit **`22a4c94`** was pushed to `main`, and live `/api/health` returned **200**. That deploy contains only the tunnel fallback change, not the audit fixes. The quick tunnel is still temporary: if the tunnel or the PC stops, the live API will return 502 again.
