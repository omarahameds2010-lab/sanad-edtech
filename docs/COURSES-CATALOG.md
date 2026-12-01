# /courses catalog — architecture, data map, and ADRs

## Verified scope

This is a **frontend-first catalog redesign on one URL, `/courses`**, plus a narrow, explicitly approved backend contract extension. No new dependency, route architecture, auth, progression, enrollment/checkout, or lesson behavior was added. The page uses the existing SANAD `useLang` AR/EN mechanism, design tokens, CSS approach, `apiFetch`, and Next.js App Router.

The original Phase-0 stop condition was real: `Course` had `grade`, `level`, `language`, `price`, and `currency`, but **no `subject`, `term`, teacher id/avatar, list meta, or cross-tenant catalog**, and the host-tenant list could not show other teachers. The project owner approved a narrow backend contract change; nothing is invented when a field is absent.

## What was added (backend contract, minimal)

Prisma `Course`:
- `subject String?`
- `term String?`

Migration `20261201120000_course_catalog_taxonomy` adds those columns and `(tenantId, subject)` / `(tenantId, term)` indexes. Both are nullable; existing teacher-authored rows keep working. Current seeded courses are backfilled `subject='arabic'` because they are actually Arabic; no grade/subject is inferred from titles. `CreateCourseRequest` / `UpdateCourseRequest` accept optional `subject`, `term`; current `grade`, `level`, `language`, `price`, `currency` still work.

Public read model (`apps/api/src/modules/courses/public-catalog.controller.ts` + `CoursesService.getPublicCatalog`):
- `GET /api/v1/public/catalog`
- Cross-**tenant**, read-only, returns only `PUBLIC + PUBLISHED` courses from `ACTIVE`/`GRACE_PERIOD` tenants.
- Safe fields only: `id,title,slug,shortDescription,description,thumbnailUrl,visibility,level,language,grade,subject,term,price,currency,status,createdAt,teacher{id,name}`.
- Real aggregates from published lessons: `lessonsCount`, `examsCount`, `assignmentsCount`, `durationMin`, `sections` (public structure; **not** lesson body, video URLs, answers, or server-withheld content).
- `total` + server-computed `facets`: `subjects,grades,terms,levels,languages,teachers,prices`. Because the current catalog response is complete (not paginated), counts are accurate; a future paginated API must compute facets server-side.
- Existing `GET /api/v1/public/courses` (host tenant) is unchanged; existing `GET /api/v1/public/courses/:slug/structure` remains and now also returns `subject/grade/term`. `getCourseStructureBySlug` reuses the explicit-RLS raw read so shared-domain Ahmed/Salih links work; `getCourseStructureForStudent` is unchanged and still requires `ACTIVE` enrollment.

### RLS preservation

`getPublicCatalog` first calls existing `SECURITY DEFINER app_list_active_tenant_ids()`, then per tenant opens a `$transaction`, calls `applyTenantContext(tx, tenantId)` (`set_config('app.tenant_id', $1, true)`), and runs raw SQL inside the same transaction. Tenant-local filters and RLS are both applied. No superuser, no `BYPASSRLS`, no runtime privilege is added. Raw SQL is inside `apps/api/src/modules/courses/courses.service.ts`, not accepted from the client. **No API privacy data is cached with the public catalog.**

Per-user data is separate and authenticated, in a different request:
- `GET /api/v1/enrollments/me` → `getMyEnrollments`
- `GET /api/v1/student/courses/:courseId/progress` → `getCourseProgress`
- `GET /api/v1/progression/courses/:courseId` → `getStudentProgression`

Enroll/paid CTA still uses the **existing** `POST /api/v1/enrollments/courses/:courseId/enroll` and `/checkout/:slug` flow; `402`, `409`, and `LESSON_LOCKED` semantics are not reimplemented. Lock state is only rendered from server data. The client never invents unlocks.

## Capability matrix (what the UI may show)

| UI feature | Real field/source | Behavior when missing |
|---|---|---|
| Title | `title` | required; hidden meta not invented |
| Teacher | `teacher.name`, optional `teacher.id` | name shown if present; teacher filter hidden without id; generated initial, no fake avatar |
| Subject | `courses.subject` + subject registry | `subject=null` → neutral unclassified card; no title parsing; filter/rail omit missing values |
| Grade | `grade` | chip hidden; grade filter hidden unless >1 real value; raw unknown value shown, not a fake stage |
| Grade numeral on cover | `grade` key/alias | falls back to subject letter; **not** parsed from title |
| Term | `term` | hidden; term filter hidden if no real values |
| Level | `level` | chip hidden; filter hidden unless >1 value |
| Language | `language` | chip/filter only when useful; raw value fallback |
| Lessons | `lessonsCount` | hidden when 0 |
| Duration | `durationMin` | hidden when 0; uses real `Lesson.duration` seconds summed and rounded to minutes |
| Exams | `examsCount` | no exam count shown; SANAD rule strip requires **both** `assignmentsCount>0 && examsCount>0` for non-enrolled illustration |
| Assignments | `assignmentsCount` | no assignment count shown; no rule claim without it |
| Price/Free | `price`, `currency`; free = numeric price ≤ 0 | uses `Intl`/repo `priceLabel`; paid filter hidden unless both free and paid exist |
| Enrollment | `getMyEnrollments` `ACTIVE` | guest mode; no personal data in public payload |
| Progress / next state | `getCourseProgress.progressPercent/completed` + `getStudentProgression` `isUnlocked/isAvailable/isLocked` | no ring/next lesson without authenticated data; next = first server-open item, otherwise locked |
| Completed | `getCourseProgress.completed` / 100% | not shown without real data |
| Continue learning | active enrollment + real progress + first server-open lesson | guests see SANAD rule; authenticated users without enrollment see no fake card |
| Lesson outline | `CourseStructure.sections` + `StructureLesson` | only published, server-returned lessons; lock state as returned; no withheld content |
| Pagination | currently complete catalog + `total` | no client-inferred paginated totals; `Load more` not shown because no next cursor |
| Facets | server `facets` / complete list | not shown when empty |

No ratings, student counts, bestseller/new badges, testimonials, invented subjects, or fake progress. Counts are only from real rows. `thumbnailUrl` is optional; generated CSS/SVG cover is always available; no raster is generated.

## Page structure

1. Compact header; real counters only (`total`, distinct teachers, distinct subjects); prominent search with `/` and `Cmd/Ctrl+K`.
2. Continue learning (authenticated + real active enrollment + real progress/next); guest strip of SANAD rule.
3. Sticky subject rail + filter bar; chips, clear-all, live result count, mobile bottom sheet.
4. **Discover** (no search/filters): Start free, one shelf per real subject, `See all`, Teacher rail.
5. **Results** (any active search/filter): Grid/List on same URL; removable active chips.
6. Per-zone loading / empty / no-results / error / partial-data states with recovery.

Subjects are **one registry**: `apps/web/app/(public)/courses/lib/registry.ts`. IDs `arabic`, `mathematics`, `science`, `physics`, `chemistry`, `biology`, `english`, `computer-science`. Applicable stages are recorded. Labels are AR/EN. Six colors are reused from the actual landing subject entries. Two new accessible colors are proposed/implemented in this registry only (not landing tokens): Biology `#9D174D` (soft `#fdf2f8`) and Science `#6B21A8` (soft `#f5f3ff`); no hex values are copied from the task brief. One inline SVG stroke family. Current data has Arabic only; no Science/Biology courses are fabricated. The unrelated landing-page overlap observation is **reported, not fixed**.

## URL-as-state

Keys: `q`, `subject`, `grade`, `teacher`, `price`, `term`, `level`, `language`, `sort`, `view`. Defaults omitted. `applyCatalogView` = `filterCourses` + `sortCourses`, pure and unit-tested. Discover = `!hasActiveFilters`; `sort`/`view` are not filters. Back/forward restores exact view. Unknown `sort`/`view`/`price` safe-default; no global filter store.

- search `q`: local echo, **250 ms** debounce, `router.replace`, stale timers cancelled, no request races (catalog fetched once, filtering pure).
- committed filter/rail/teacher changes: `router.push`.
- grid/list + clear-in-place where noted: `router.replace`.
- `scroll={false}` for catalog navigation.
- `useSearchParams` inside a named `<Suspense>` boundary.

## Quick View

Next.js intercepting route `apps/web/app/(public)/courses/@modal/(.)[slug]/page.tsx`, slot `@modal`, `@modal/default`, and `apps/web/app/(public)/courses/layout.tsx`. Card links `/courses/<slug>`. On in-app navigation, modal on `/courses/<slug>`; direct URL still renders `apps/web/app/(public)/courses/[slug]/page.tsx`. No framework/architecture fallback needed.

Drawer: `role="dialog" aria-modal`, title, focus trap, **Esc**, backdrop/`×` close, `router.back`, body scroll lock + restore, focus restoration, reduced-motion. Content = public structure; no fake unlocked state; no server-withheld content. CTA existing enroll/checkout. Logical inline-end; mobile full width. Shared URL. CSS first; native `prefers-reduced-motion`; no animation library.

## Motion / CLS / a11y

Functional only: ≤3px hover, pressed, focus-visible, simple fade/slide drawer, progress ring once, shelf horizontal snap; no parallax/3D/glow/neon/sparkles. `prefers-reduced-motion: reduce` disables. Uniform cards, 16:9 covers, 2-line title/2-line desc, bottom-pinned footer; skeleton same dimensions; sticky offsets; `scroll-margin`, no horizontal overflow intent. Logical CSS properties; only direction-dependent `@modal` handled by CSS `inset-inline-end`, drawer animation `dir=rtl`. `aria-live` counts, `aria-pressed`, `aria-label`, `role=list`, stable keys. `Intl`/locale consistent Arabic-Indic vs Latin rendering; current rendering is client after hydration (not a shared-cache personal mix). No new dependency.

## ADRs

1. **Dual mode on one URL.** Discover vs Results is derived from URL, not duplicated routes/state; improves shared links/back button. Existing detail `/courses/<slug>` preserved.
2. **URL-as-state + push/replace.** Shareable/restorable views; replace for typing/display noise, push for committed filters. Rejected global store.
3. **Generated covers.** Real subjects distinguishable without images; CSS/SVG only, optional real `thumbnailUrl` underneath; `aria-hidden`; no raster/new dependency; no fake metadata on cover.
4. **Intercepting-route Quick View.** Real URL + direct page fallback + keyboard/focus safe drawer; no duplicated detail renderer. Rejected modal-only state.
5. **Capability gating.** Hide features whose real field is absent; no title inference, no fake fallbacks; current `subject=null`/`term=null` safe. Rejected parsing grade/subject from titles.
6. **One subject registry.** AR/EN, color, icon, stage, future 8 subjects, raw unknown values, neutral fallback. Rejected per-card color maps.
7. **Public vs per-user data split.** Public catalog cacheable; authenticated personal requests separate; RLS explicit per-tenant transactions. Rejected mixing progress into shared catalog.

## Backend requirements — proposed, NOT implemented

- **Scale:** server-side filters/sort, stable cursor pagination (`limit`, `cursor`, `nextCursor`, `hasNextPage`), exact `total`, server facets, avoid huge nested `sections` in list response; fetch structure for Quick View separately. Current complete non-paginated list is accurate now but grows with tenants/courses.
- **Teacher authoring:** wire `subject`, `term`, `grade`, `level`, `language` into teacher create/edit UI; validate registry keys; optional `avatarUrl` (not added to `users`; generated initials used). DB DTO already accepts `subject/term`.
- **Taxonomy quality:** canonical grade keys + `stage`; canonical `term-1/term-2`; populate `term`, `level`, `language`, `subject` for every published course; no title inference. `science`, `biology`, etc. have no data yet.
- **`nextLessonState` aggregate:** optional precomputed per-user next state; currently separate progression request + first server-open item.
- **Assignment/exam step metadata:** explicit `examAtEveryStep`/per-step linkage; currently `assignmentsCount` + `examsCount`, not a guarantee of every-step wiring. Current SANAD rule copy remains; strip gated on both counts.
- **Search semantics:** accent-folding, teacher id/subject server search if moved server-side; current pure `.toLocaleLowerCase` contains on a complete list.
- **Accessibility/perf measurement:** real WCAG 2.2 AA audit + keyboard SR matrix + 360/768/1024/1440 RTL/LTR screenshot matrix + Core Web Vitals. Build/tests pass; **CWV and full device matrix are NOT measured**. Production hydration re-test after final build; guest `401 /api/auth/refresh` is normal and already caught.
- **Unrelated observation only:** landing-page `#subjects` CTA appears clipped behind cards; not fixed (out of scope).

## Unrelated landing observation (do not fix here)

`apps/web/app/components/landing/Subjects.tsx` renders a section-level `<Link href="/courses">` after `.lp-bento`, while per-card `.lp-unveil` CTAs are hidden `grid-template-rows:0fr`. User-observed clipping/z-index issue on **landing** is outside this task and was not modified.

## Verification evidence

- `pnpm build` — 4 packages successful (then `next build` 28 pages + route).
- API typecheck `tsc --noEmit`, web typecheck `tsc --noEmit`.
- `pnpm --filter api exec jest --config jest.config.js --runInBand` — see final report; new `getPublicCatalog` + structure tests included.
- `pnpm --filter web test` — new pure filter/parse/serialization/view-model tests.
- Live local API `GET /api/v1/public/catalog` returned real current local rows; `/api/v1/public/courses/arabic-2-bacc-term/structure` returned cross-tenant public structure. Arabic console output encoding in PowerShell does not change API JSON.
- Local migration applied 11/11; **Supabase migration `20261201120000_course_catalog_taxonomy` applied** + `subject='arabic'` backfill. Supabase had 5 users/7 courses before this migration; no RLS policy changes. Supabase RLS e2e **5/5** re-run after migration with `RLS_ADMIN_URL=SUPABASE_OWNER_URL`, `RLS_APP_URL=SUPABASE_APP_URL` (exact `rls-isolation.e2e-spec.ts`; no RLS policy changes).
- No new package. No backend enrollment/checkout/lesson changes.
