# BEFORE / AFTER — The Self-Audit That Became Our Roadmap

**English** · [العربية](#العربية)

![Audit published](https://img.shields.io/badge/self--audit-16%20Oct%202026-111827?style=for-the-badge)
![Snapshot](https://img.shields.io/badge/verified%20snapshot-26%20Dec%202026-047857?style=for-the-badge)
![Updated](https://img.shields.io/badge/updated-26%20Dec%202026-0f766e?style=for-the-badge)
![Tests](https://img.shields.io/badge/tests-1%2C162%20verified-7c3aed?style=for-the-badge)

> **Canonical companion files:** [`docs/AUDIT-2026-10-16.md`](./AUDIT-2026-10-16.md) — the original audit · [`docs/CURRENT-STATE.md`](./CURRENT-STATE.md) — the canonical current snapshot.
>
> **Latest full re-run — 26 December 2026:** API **575/575** (57 suites) · Web **362/362** (28 files) · SANAD RAG **225** pytest = **1,162 passing tests**. This supersedes the earlier 7 December snapshot (API 546, Web 310, RAG 225 = 1,081) and the 13 December case-study snapshot (API 575, Web 334 = 909 + RAG 225 = 1,134); the growth table below keeps every historical snapshot for audit.

---

## 1. Why this document exists

On **16 October 2026** we did something uncomfortable: we audited our own codebase line by line and wrote down every weakness in a public document, [`docs/AUDIT-2026-10-16.md`](./AUDIT-2026-10-16.md). It described a project with real ambition and real holes: a payment funnel that rejected valid orders, webhooks that could not be trusted, tenant isolation that existed in the database but was not enforced by the running API, and several capabilities that existed mostly on paper.

We did not delete the audit. **We kept it in the repository and turned it into a backlog.**

Ten weeks later, this is the difference between that document and today — what changed, how each change was verified, and what is still honestly missing.

---

## 2. From audit to roadmap

```mermaid
flowchart LR
    A["16 Oct 2026<br/>Brutal self-audit published"] --> B["Every finding becomes a tracked workstream"]
    B --> C["Isolation & Auth<br/>Money & Webhooks"]
    B --> D["Learning loop<br/>Certificates & Notifications"]
    B --> E["Analytics & Finance<br/>Grounded RAG (SANAD)"]
    C --> F["26 Dec 2026<br/>575 API + 362 web + 225 RAG = 1,162 tests"]
    D --> F
    E --> F
    F --> G["Remaining gaps documented openly<br/>in CURRENT-STATE.md"]
```

---

## 3. Before → After by subsystem

| Area | Before (16 Oct 2026 audit) | What changed | After (verified snapshot) |
| --- | --- | --- | --- |
| **Tenant isolation** | RLS policies were not yet enforced by the running API; the runtime used a privileged database role. | Runtime connects as `app_user` (no `SUPERUSER`, no `BYPASSRLS`). Transaction-local `set_config('app.tenant_id', …)` is injected around every Prisma operation. JWTs must match the Host-resolved tenant. | **FORCE ROW LEVEL SECURITY** on every tenant-scoped table. Isolation e2e suite passes **5/5** locally and against the Supabase standby. |
| **Money & payments** | Order creation rejected valid requests, pricing was not canonicalised in minor units, idempotency keys collided, and BigInt money could not cross JSON. Webhooks lacked raw-body HMAC verification and atomic completion. | Canonical integer minor units; money serialised as JSON strings; idempotent order/intent flows with renew-in-place and stale-key guards; voucher checkout; HMAC-verified provider webhooks completing payment + ledger + entitlement + outbox in **one transaction**. | Local end-to-end money proofs: checkout **23/23**, webhook round trip **25/25**, refunds **26/26** (surgical entitlement revoke, balanced ledger, voucher restore). *No real Paymob/Fawry sandbox charge yet.* |
| **Auth & abuse resistance** | Tenant/host binding, feature-flag parsing, token lifecycle and throttling had defects or gaps. | JWT `tenantId` must match the host-resolved tenant; feature flags accept both raw booleans and objects; rotating refresh sessions with reuse detection; client single-flight silent refresh; Redis-backed **shared** rate limiting with per-instance fallback. | Tenant mismatch rejected; 120/min route ceiling, login 10/min, register 5/min, refresh 30/min shared across API instances. |
| **Learning loop** | Per-student entry unlocks were not persisted server-side; no assignment retakes; no server-side exam expiry. | `student_lesson_unlocks` with per-student unique constraint; assignment retakes up to `maxAttempts` with server timers and 409 concurrent-start guard; derived exam `expiresAt`; delayed Bull **`exam-expiry`** worker marking abandoned attempts `TIMED_OUT`; unified grading queues and teacher re-grading. | `ENTER_ASSIGNMENT → exam`, `ENTER_EXAM → next lesson`, enforced by the server. Timers are server-authoritative. In-progress work never appears in grading queues. |
| **Certificates & notifications** | Not present. | One emerald/gold certificate document used by teacher print pages (AR/EN toggle) and the public preview; **AUTO certificates** derived only from recorded work; partial unique index prevents duplicate AUTO certificates; in-app notification bell + fan-out. | Live run produced exactly **one AUTO certificate + its notification**. Notifications fire on graded exams, graded assignments, issued certificates and newly published lessons. |
| **Analytics & finance** | Teacher analytics was mocked; no finance statement existed. | Tenant-scoped analytics derived from real published courses, enrollments, lessons, submissions, exam attempts and pending grading, clamped by the plan's retention (7/30/90 days). Read-only ledger-derived finance statement with BigInt minor units as strings, Cairo-month DST-correct trend, double-entry drill-down and CSV export. | Real numbers only; commission, payouts, disputes, sealed statements and PDF/Excel exports are explicitly shown as **not tracked** — never estimated. |
| **SANAD grounded RAG** | A standalone FastAPI prototype outside the LMS. | Shared console in the student dock and teacher rail: branch-scoped retrieval over **35 sources / 8 branches**, Arabic-aware passage highlighting with citations, Markdown evidence export, extractive engine transparency chips, `/` focus and Esc shortcuts. Tenant-scoped `sanad_sources` ingest registry (FORCE RLS) indexes lessons, assignments, exams, transcripts and graded student work; archive hides a source from every scope. | Live proof: teacher ingest → 1 chunk indexed → branch ask returned the passage → archive removed it from scope; RLS check showed **1 row** for the owning tenant and **0** for another. **225 pytest** tests in the RAG service. |
| **Outbox & event delivery** | No delivery pipeline. | Transactional outbox (migration #9) with an opt-in, tenant-scoped Bull sweep; HMAC-SHA256 signed HTTP delivery; retry/backoff/dead-letter state; ADMIN-only dead-letter list/requeue under RLS; optional payload-free HMAC dead-letter alert. | Local HTTP-sink proof **5/5**: valid HMAC + `publishedAt`, 500 retry → success, permanent 4xx dead-letter, no redelivery, ADMIN list/requeue under RLS. *External delivery is disabled by default and not live-proven.* |
| **Catalog & onboarding** | Flat course list; tenants created manually. | Cross-tenant `PUBLIC / PUBLISHED` catalog with real counts and facets, subject rail, filters, generated covers and keyboard-safe Quick View modal. Student registration accepts a server-validated `tenantSlug`; teachers get an empty independent tenant via the narrow `SECURITY DEFINER` function `app_create_tenant_for_teacher()`. | **7 published courses** served by the live catalog; teachers can never be injected into another tenant; `tenantSlug` is rejected for TEACHER accounts. |
| **Testing & operations** | A smaller automated suite; the audit itself was needed to expose gaps. | Test suites grew with every remediation bundle. Demo tooling added idempotent start/up/stop scripts, PID-ownership checks, a supervised watchdog, static ngrok tunnel and reset/doctor smokes. | **API 575/575** (57 suites) · **Web 362/362** (28 files) · **RAG 225 pytest** · **1,162 total** · RLS e2e **5/5** · root production build **4/4**. |

---

## 4. Test-suite growth (verified snapshots)

The numbers below are the verified suite totals recorded at each release snapshot; the RAG service's **225 pytest** tests are additional to the API/web suites. The latest full re-run on **26 December 2026** measured **575 API** tests (57 suites), **362 web** tests (28 files), and **225 RAG** tests — **1,162 total**.

| Snapshot (2026) | API tests | Web tests | RAG tests |
| --- | ---: | ---: | ---: |
| 28 Oct | 344 | 137 | — |
| 30 Nov | 416 | 159 | — |
| 1 Dec | 442 | 181 | — |
| 2 Dec | 445 | 202 | — |
| 5 Dec | 517 | 285 | 225 |
| 7 Dec | 546 | 310 | 225 |
| 13 Dec | 575 | 334 | 225 |
| **26 Dec** | **575** | **362** | **225** |

```text
API  ██████████████████████████████████████████████████████████ 575  (57 suites)
Web  ████████████████████████████████████ 362  (28 files)
RAG  ██████████████████████ 225  (pytest)
                                                          ────────────
                                                           1,162 verified tests
```

> Totals follow the documented release snapshots; bar lengths are scaled illustration (≈ tests ÷ 10). The 13 December row is the case-study snapshot (API 575, web 334 across 26 files); the 26 December full re-run measured web **362/362** across **28 files** with API unchanged at 575 and RAG at 225. API/web totals are `575 + 362 = 937`; adding the 225 RAG tests gives **1,162**.

---

## 5. Verification evidence

| Evidence | Result |
| --- | --- |
| API unit/integration suite | **575/575** passing (57 suites) — re-run 26 Dec 2026 |
| Web test suite | **362/362** passing (28 files) — re-run 26 Dec 2026 |
| SANAD RAG service | **225** pytest tests — re-run 26 Dec 2026 |
| RLS isolation e2e (local, as `app_user`) | **5/5** |
| RLS isolation e2e (Supabase standby) | **5/5** |
| Root production build | **4/4** tasks |
| Local money proofs (as `app_user`) | checkout **23/23** · webhook round trip **25/25** · refunds **26/26** |
| Outbox local HTTP sink | **5/5** |
| Live certificate run | exactly **1** AUTO certificate + notification |
| Live SANAD ingest → ask → archive | passage returned then hidden; RLS **1 vs 0** rows |

---

## 6. Timeline — ten weeks of closing the audit

| Date (2026) | Milestone |
| --- | --- |
| **16 Oct** | Line-by-line field audit published in `docs/AUDIT-2026-10-16.md`; JWT/host binding and feature-flag defects fixed the same day. |
| **17 Oct** | Payment funnel (bundle A), signed webhook round trip with atomic completion (bundle B), refunds/money-out (bundle C), and per-student entry unlocks. |
| **20–25 Oct** | Web/API go-live hardening; session persistence across reloads; student academic light theme; manuscript-style curriculum and lesson workspace. |
| **28 Oct** | Security quick wins (global throttler, locked-lesson redaction) and assignment retakes (migration #8). |
| **14–16 Nov** | Voucher checkout (402 guard, idempotent enrollment); **RLS runtime activation as `app_user`**; demo reset/doctor tooling and tunnel fallback sync. |
| **17–19 Nov** | Teacher analytics workspace; server-side exam expiry worker; Redis-backed shared rate limiting. |
| **20–24 Nov** | Transactional outbox delivery (migration #9), dead-letter ADMIN API, optional payload-free alerting; local-sink **5/5** proof. |
| **30 Nov – 2 Dec** | Independent tenant separation, teacher self-service tenant, unified grading queues + re-grading, cross-tenant catalog with subject taxonomy (migration #11), teacher self-tenant function (#12). |
| **5–7 Dec** | SANAD RAG console + tenant-scoped ingest registry; ledger-derived teacher finance statement; certificates + notifications; **1,081 verified tests at the 7 Dec snapshot**. |
| **13 Dec** | Full bilingual case study recorded API **575/575** (57 suites) and web **334** tests (26 files) as an intermediate snapshot. |
| **26 Dec** | Live demo served through a static ngrok dev domain with a supervised auto-recovery watchdog; full suites re-run — API **575/575**, web **362/362** (28 files), RAG **225** = **1,162 verified tests**; this bilingual Before/After document updated to the unified total. |

---

## 7. What is still honestly open

The audit taught us that hiding gaps is worse than having them. These are tracked in [`docs/CURRENT-STATE.md`](./CURRENT-STATE.md) and shown as limitations — not simulated:

| Area | Status as of 26 Dec 2026 |
| --- | --- |
| **Hosting** | API and RAG currently run on a local machine behind a static ngrok dev domain with a watchdog; Supabase is a prepared standby behind the newest migrations. Laptop-off availability is **not** solved yet. |
| **Live payment gateway** | Paymob/Fawry code and local proofs exist, but a real sandbox charge and refund have not been run; Instapay / Vodafone Cash / e&money are scaffolding. |
| **Outbox external delivery** | Disabled unless both webhook URL and secret are configured; no external receiver, dead-letter UI or reconciliation worker yet. |
| **Video webhook** | Bunny webhook route is implemented and unit-tested, but no live Bunny round trip has been verified; the demo uses unlisted YouTube. |
| **Progression types** | Only `ENTER_ASSIGNMENT` and `ENTER_EXAM` are active. `COMPLETE_*`, `PASS_EXAM`, `SCORE_THRESHOLD`, `TIME_ELAPSED` and manual unlocks remain extension points. |
| **Assessment feedback** | `ExamAttempt` has no `feedback` column; word-level answer↔review highlighting is not persisted yet (the result view uses an honest aggregate bridge). |
| **Finance** | Commission, pending/available balances, payouts, sealed statements, disputes and PDF/Excel exports are not implemented. |
| **Performance evidence** | Full Core Web Vitals and the complete viewport matrix have not been measured. |

---

## 8. Closing note

The original audit is still in the repository, unedited. That is the point: **the before is public, the after is testable, and the remaining gaps are written down.** Anyone can compare the two documents, run the suites, and decide how far the project has come.

**Live demo:** [sanad-edtech.vercel.app/demo](https://sanad-edtech.vercel.app/demo) · **Repository:** [github.com/omarahameds2010-lab/sanad-edtech](https://github.com/omarahameds2010-lab/sanad-edtech)

---

<a id="العربية"></a>

# قبل / بعد — التدقيق الذاتي الذي تحوّل إلى خريطة طريق

[English](#before--after--the-self-audit-that-became-our-roadmap) · **العربية**

![تاريخ التدقيق](https://img.shields.io/badge/التدقيق%20الذاتي-16%20أكتوبر%202026-111827?style=for-the-badge)
![لقطة موثقة](https://img.shields.io/badge/لقطة%20موثقة-26%20ديسمبر%202026-047857?style=for-the-badge)
![تحديث](https://img.shields.io/badge/تحديث-26%20ديسمبر%202026-0f766e?style=for-the-badge)
![الاختبارات](https://img.shields.io/badge/الاختبارات-1%2C162%20موثقًا-7c3aed?style=for-the-badge)

> **الملفات المرافقة الرسمية:** [`docs/AUDIT-2026-10-16.md`](./AUDIT-2026-10-16.md) — التدقيق الأصلي · [`docs/CURRENT-STATE.md`](./CURRENT-STATE.md) — اللقطة الحالية الرسمية.
>
> **أحدث إعادة تشغيل كاملة — 26 ديسمبر 2026:** API **575/575** (57 مجموعة) · Web **362/362** (28 ملفًا) · SANAD RAG **225** pytest = **1,162 اختبارًا ناجحًا**. هذا يحدّث لقطة 7 ديسمبر السابقة (API 546، Web 310، RAG 225 = 1,081) ولقطة دراسة الحالة في 13 ديسمبر (API 575، Web 334 = 909 + RAG 225 = 1,134)؛ جدول النمو أدناه يحتفظ بكل اللقطات التاريخية للتدقيق.

---

## 1. لماذا وُجد هذا المستند؟

في **16 أكتوبر 2026** فعلنا شيئًا غير مريح: دقّقنا في الكود الخاص بنا سطرًا بسطر، وكتبنا كل نقاط الضعف في مستند عام هو [`docs/AUDIT-2026-10-16.md`](./AUDIT-2026-10-16.md). وصف المستند مشروعًا بطموح حقيقي وثغرات حقيقية: مسار دفع يرفض طلبات صحيحة، وويب هوكس لا يمكن الوثوق بها، وعزل مستأجرين موجود في قاعدة البيانات لكن الـ API الفعلي لا يفرضه، وعدة قدرات كانت موجودة على الورق أكثر من الواقع.

**لم نحذف التدقيق. أبقيناه في المستودع وحوّلناه إلى قائمة مهام.**

بعد عشرة أسابيع، هذا هو الفرق بين ذلك المستند واليوم — ماذا تغيّر، وكيف تم إثبات كل تغيير، وما الذي لا يزال ناقصًا بصدق.

---

## 2. من التدقيق إلى خريطة الطريق

```mermaid
flowchart LR
    A["16 أكتوبر 2026<br/>نشر تدقيق ذاتي قاسٍ"] --> B["كل ملاحظة أصبحت مسار عمل متتبعًا"]
    B --> C["العزل والمصادقة<br/>المال والويب هوكس"]
    B --> D["حلقة التعلم<br/>الشهادات والإشعارات"]
    B --> E["التحليلات والمالية<br/>RAG الموثّق (سند)"]
    C --> F["26 ديسمبر 2026<br/>575 API + 362 ويب + 225 RAG = 1,162 اختبارًا"]
    D --> F
    E --> F
    F --> G["الفجوات المتبقية موثقة بشفافية<br/>في CURRENT-STATE.md"]
```

---

## 3. قبل ← بعد حسب النظام الفرعي

| المجال | قبل (تدقيق 16 أكتوبر 2026) | ما الذي تغيّر | بعد (اللقطة الموثقة) |
| --- | --- | --- | --- |
| **عزل المستأجرين** | سياسات RLS لم تكن مفروضة بعد من الـ API العامل؛ وقت التشغيل كان يستخدم دور قاعدة بيانات ذا صلاحيات عليا. | وقت التشغيل يتصل بدور `app_user` (بدون `SUPERUSER` وبدون `BYPASSRLS`). يتم حقن `set_config('app.tenant_id', …)` محليًا داخل المعاملة حول كل عملية Prisma. رمز JWT يجب أن يطابق المستأجر المستخرج من الـ Host. | **FORCE ROW LEVEL SECURITY** على كل جدول تابع لمستأجر. اختبار عزل e2e ينجح **5/5** محليًا وعلى نسخة Supabase الاحتياطية. |
| **المال والمدفوعات** | إنشاء الطلب كان يرفض طلبات صحيحة، والتسعير لم يكن موحّدًا بالوحدات الصغرى، ومفاتيح الـ idempotency كانت تتصادم، وأرقام BigInt لم تكن تعبر JSON. الويب هوكس كانت تفتقر إلى تحقق HMAC من الجسم الخام وإلى الإتمام الذري. | وحدات صغرى صحيحة موحّدة؛ المال يُسلَّم كنصوص JSON؛ تدفقات طلب/نية idempotent مع تجديد في المكان وحماية المفاتيح المنتهية؛ دفع بالكوبونات؛ ويب هوكس موقّعة بـ HMAC تُكمل الدفع + الدفتر + الاستحقاق + الـ outbox في **معاملة واحدة**. | إثباتات محلية end-to-end: checkout **23/23**، جولة webhook **25/25**، الاسترداد **26/26** (إلغاء استحقاق جراحي، دفتر متوازن، استعادة كوبون). *لا توجد بعد عملية Paymob/Fawry حقيقية في الـ sandbox.* |
| **المصادقة ومقاومة الإساءة** | ربط المستأجر بالـ Host، وتحليل Feature flags، ودورة حياة الرموز، والـ throttling بها عيوب أو فجوات. | `tenantId` في JWT يجب أن يطابق مستأجر الـ Host؛ Feature flags تقبل الشكلين boolean والكائن؛ جلسات تحديث دوّارة مع كشف إعادة الاستخدام؛ تحديث صامت single-flight في العميل؛ Rate limiting **مشترك** عبر Redis مع بديل لكل نسخة. | رفض عدم تطابق المستأجر؛ حد 120/دقيقة للمسارات، تسجيل دخول 10/دقيقة، تسجيل 5/دقيقة، تحديث 30/دقيقة مشتركة بين نسخ الـ API. |
| **حلقة التعلم** | فتح الدروس لكل طالب لم يكن محفوظًا على السيرفر؛ لا إعادة محاولات للواجبات؛ لا انتهاء صلاحية للامتحانات على السيرفر. | جدول `student_lesson_unlocks` بقيد فريد لكل طالب؛ إعادة محاولات الواجبات حتى `maxAttempts` بمؤقتات سيرفر وحماية 409 عند البدء المتزامن؛ `expiresAt` مشتق للامتحان؛ عامل Bull مؤجل **`exam-expiry`** يحوّل المحاولات المهجورة إلى `TIMED_OUT`؛ طوابير تصحيح موحدة وإعادة تقييم للمدرس. | `ENTER_ASSIGNMENT ← الامتحان` و`ENTER_EXAM ← الدرس التالي` مفروضان من السيرفر. المؤقتات مرجعها السيرفر. الأعمال قيد الحل لا تظهر أبدًا في طوابير التصحيح. |
| **الشهادات والإشعارات** | غير موجودة. | تصميم شهادة واحد زمردي/ذهبي تستخدمه صفحات طباعة المدرس (تبديل عربي/إنجليزي) والمعاينة العامة؛ **شهادات AUTO** مشتقة فقط من العمل المسجّل؛ فهرس فريد جزئي يمنع تكرار شهادات AUTO؛ جرس إشعارات داخل المنصة مع توزيع. | تشغيل حي أنتج **شهادة AUTO واحدة بالضبط + إشعارها**. الإشعارات تُطلق عند تصحيح امتحان أو واجب، إصدار شهادة، ونشر درس جديد. |
| **التحليلات والمالية** | تحليلات المدرس كانت وهمية؛ ولا كشف مالي. | تحليلات خاصة بالمستأجر من كورسات منشورة وتسجيلات ودروس وواجبات ومحاولات امتحانات وتصحيح معلّق حقيقية، مقيّدة بخطة الاحتفاظ (7/30/90 يومًا). كشف مالي للقراءة فقط مشتق من الـ ledger بوحدات صغرى BigInt كنصوص، واتجاه شهور القاهرة بتوقيت DST صحيح، وتفصيل قيود مزدوجة وتصدير CSV. | أرقام حقيقية فقط؛ العمولة والمدفوعات للمدرسين والنزاعات والكشوف المختومة وتصدير PDF/Excel تظهر صراحة كـ **غير متتبعة** — ولا تُقدَّر تخمينًا. |
| **سند RAG الموثّق** | نموذج FastAPI منفصل خارج الـ LMS. | وحدة تحكم مشتركة في شريط الطالب وشريط المدرس: استرجاع حسب الفرع فوق **35 مصدرًا / 8 فروع**، تظليل مقاطع يراعي العربية مع اقتباسات، تصدير أدلة Markdown، شرائح شفافية للمحرك الاستخراجي، اختصار `/` وEsc. سجل استيعاب `sanad_sources` خاص بالمستأجر (FORCE RLS) يفهرس الدروس والواجبات والامتحانات والنصوص المكتوبة وأعمال الطلاب المصححة؛ الأرشفة تخفي المصدر من كل النطاقات. | إثبات حي: استيعاب من المدرس ← فهرسة chunk واحد ← سؤال الفرع أعاد المقطع ← الأرشفة أزالته من النطاق؛ فحص RLS أظهر **صفًا واحدًا** للمستأجر المالك و**صفرًا** لمستأجر آخر. **225 اختبار pytest** في خدمة RAG. |
| **الـ Outbox وتسليم الأحداث** | لا توجد خط أنابيب تسليم. | Outbox معاملاتي (هجرة #9) مع مسح Bull اختياري خاص بالمستأجر؛ تسليم HTTP موقّع بـ HMAC-SHA256؛ إعادة محاولة/تراجع/حالة dead-letter؛ واجهة ADMIN فقط لسرد وإعادة إرسال الـ dead-letter تحت RLS؛ تنبيه HMAC اختياري بدون حمولة. | إثبات محلي بـ HTTP sink **5/5**: HMAC صحيح + `publishedAt`، إعادة محاولة بعد 500 ← نجاح، 4xx دائم ← dead-letter، لا إعادة تسليم، سرد/إعادة إرسال ADMIN تحت RLS. *التسليم الخارجي معطّل افتراضيًا وغير مُثبت حيًا.* |
| **الكتالوج والتسجيل** | قائمة كورسات مسطحة؛ والمستأجرون يُنشَؤون يدويًا. | كتالوج عابر للمستأجرين `PUBLIC / PUBLISHED` بعدّادات وفلاتر حقيقية، شريط مواد، وفلاتر، وأغلفة مولّدة، ونافذة Quick View آمنة بلوحة المفاتيح. تسجيل الطالب يقبل `tenantSlug` مُتحقق منه من السيرفر؛ المدرس يحصل على مستأجر مستقل فارغ عبر دالة `SECURITY DEFINER` ضيقة اسمها `app_create_tenant_for_teacher()`. | **7 كورسات منشورة** يخدمها الكتالوج الحي؛ لا يمكن حقن مدرس في مستأجر آخر؛ `tenantSlug` مرفوض لحسابات TEACHER. |
| **الاختبارات والتشغيل** | مجموعة اختبارات أصغر؛ والتدقيق نفسه كان ضروريًا لكشف الفجوات. | نمت المجموعات مع كل حزمة إصلاح. أُضيفت أدوات عرض: سكريبتات بدء/تشغيل/إيقاف idempotent، فحص ملكية PID، watchdog مشرف، نفق ngrok ثابت، وفحوص reset/doctor. | **API 575/575** (57 مجموعة) · **Web 362/362** (28 ملفًا) · **RAG 225 pytest** · **الإجمالي 1,162** · RLS e2e **5/5** · بناء الإنتاج الجذري **4/4**. |

---

## 4. نمو مجموعة الاختبارات (لقطات موثقة)

الأرقام أدناه هي إجماليات المجموعات الموثقة في كل لقطة إصدار؛ واختبارات **225 pytest** لخدمة RAG إضافية لمجموعتي API والويب. أحدث إعادة تشغيل كاملة في **26 ديسمبر 2026** قاست **575 اختبار API** (57 مجموعة)، **362 اختبار ويب** (28 ملفًا)، و**225 اختبار RAG** — **1,162 إجمالًا**.

| اللقطة (2026) | اختبارات API | اختبارات الويب | اختبارات RAG |
| --- | ---: | ---: | ---: |
| 28 أكتوبر | 344 | 137 | — |
| 30 نوفمبر | 416 | 159 | — |
| 1 ديسمبر | 442 | 181 | — |
| 2 ديسمبر | 445 | 202 | — |
| 5 ديسمبر | 517 | 285 | 225 |
| 7 ديسمبر | 546 | 310 | 225 |
| 13 ديسمبر | 575 | 334 | 225 |
| **26 ديسمبر** | **575** | **362** | **225** |

```text
API  ██████████████████████████████████████████████████████████ 575  (57 مجموعة)
Web  ████████████████████████████████████ 362  (28 ملفًا)
RAG  ██████████████████████ 225  (pytest)
                                                          ────────────
                                                           1,162 اختبارًا موثقًا
```

> الإجماليات تتبع لقطات الإصدار الموثقة؛ أطوال الأعمدة توضيحية بمقياس (≈ الاختبارات ÷ 10). صف 13 ديسمبر هو لقطة دراسة الحالة (API 575، والويب 334 في 26 ملفًا)؛ وإعادة التشغيل الكاملة في 26 ديسمبر قاست الويب **362/362** في **28 ملفًا** مع بقاء API عند 575 وRAG عند 225. مجموع API والويب `575 + 362 = 937`، وبإضافة 225 اختبار RAG يصبح المجموع **1,162**.

---

## 5. أدلة التحقق

| الدليل | النتيجة |
| --- | --- |
| مجموعة اختبارات API | **575/575** ناجحة (57 مجموعة) — إعادة تشغيل 26 ديسمبر 2026 |
| مجموعة اختبارات الويب | **362/362** ناجحة (28 ملفًا) — إعادة تشغيل 26 ديسمبر 2026 |
| خدمة SANAD RAG | **225** اختبار pytest — إعادة تشغيل 26 ديسمبر 2026 |
| عزل RLS e2e (محليًا بدور `app_user`) | **5/5** |
| عزل RLS e2e (نسخة Supabase الاحتياطية) | **5/5** |
| بناء الإنتاج الجذري | **4/4** مهام |
| إثباتات المال المحلية (بدور `app_user`) | checkout **23/23** · جولة webhook **25/25** · استرداد **26/26** |
| Outbox مع HTTP sink محلي | **5/5** |
| تشغيل الشهادة الحي | **شهادة AUTO واحدة** بالضبط + إشعار |
| ingest ← سؤال ← أرشفة في سند حيًا | المقطع عاد ثم اختفى؛ RLS **1 مقابل 0** صف |

---

## 6. الخط الزمني — عشرة أسابيع من إغلاق التدقيق

| التاريخ (2026) | الإنجاز |
| --- | --- |
| **16 أكتوبر** | نشر التدقيق الميداني سطرًا بسطر في `docs/AUDIT-2026-10-16.md`؛ وإصلاح عيوب ربط JWT بالـ Host وتحليل Feature flags في نفس اليوم. |
| **17 أكتوبر** | مسار الدفع (حزمة A)، جولة webhook موقّعة بإتمام ذري (حزمة B)، الاسترداد/إخراج الأموال (حزمة C)، وفتح الدروس لكل طالب. |
| **20–25 أكتوبر** | تقوية الإطلاق الحي للويب/API؛ استعادة الجلسة بعد إعادة التحميل؛ الثيم الفاتح الأكاديمي للطالب؛ واجهة منهج ومساحة درس بأسلوب المخطوطة. |
| **28 أكتوبر** | تحسينات أمان سريعة (throttler عام، حجب محتوى الدروس المقفلة) وإعادة محاولات الواجبات (هجرة #8). |
| **14–16 نوفمبر** | دفع الكوبونات (حارس 402، تسجيل idempotent)؛ **تفعيل RLS وقت التشغيل بدور `app_user`**؛ أدوات reset/doctor ومزامنة نفق fallback. |
| **17–19 نوفمبر** | مساحة تحليلات المدرس؛ عامل انتهاء صلاحية الامتحان على السيرفر؛ Rate limiting مشترك عبر Redis. |
| **20–24 نوفمبر** | تسليم Outbox معاملاتي (هجرة #9)، واجهة ADMIN للـ dead-letter، تنبيه اختياري بدون حمولة؛ إثبات HTTP sink المحلي **5/5**. |
| **30 نوفمبر – 2 ديسمبر** | فصل مستأجر مستقل، مستأجر ذاتي للمدرس، طوابير تصحيح موحدة + إعادة تقييم، كتالوج عابر للمستأجرين بتصنيف مواد (هجرة #11)، ودالة المستأجر الذاتي للمدرس (#12). |
| **5–7 ديسمبر** | وحدة تحكم SANAD RAG + سجل استيعاب خاص بالمستأجر؛ كشف مالي للمدرس من الـ ledger؛ شهادات وإشعارات؛ **1,081 اختبارًا في لقطة 7 ديسمبر**. |
| **13 ديسمبر** | دراسة الحالة الكاملة ثنائية اللغة سجّلت API **575/575** (57 مجموعة) والويب **334** اختبارًا (26 ملفًا) كلقطة وسيطة. |
| **26 ديسمبر** | الديمو الحي عبر دومين ngrok ثابت مع watchdog مشرف للتعافي التلقائي؛ إعادة تشغيل كاملة للمجموعات — API **575/575**، الويب **362/362** (28 ملفًا)، RAG **225** = **1,162 اختبارًا موثقًا**؛ وتحديث هذا المستند ثنائي اللغة للإجمالي الموحد. |

---

## 7. ما الذي لا يزال مفتوحًا بصدق

علّمنا التدقيق أن إخفاء الفجوات أسوأ من وجودها. هذه الفجوات متتبعة في [`docs/CURRENT-STATE.md`](./CURRENT-STATE.md) وتُعرض كقيود — لا تُحاكى:

| المجال | الحالة حتى 26 ديسمبر 2026 |
| --- | --- |
| **الاستضافة** | الـ API والـ RAG يعملان حاليًا على جهاز محلي خلف دومين ngrok تطويري ثابت مع watchdog؛ وSupabase نسخة احتياطية جاهزة متأخرة عن أحدث الهجرات. توفّر الخدمة واللابتوب مغلق **غير محلول بعد**. |
| **بوابة الدفع الحية** | كود Paymob/Fawry وإثباتات محلية موجودة، لكن لم تُجرَ عملية شحن واسترداد حقيقية في الـ sandbox؛ وInstapay وفودافون كاش وe&money هياكل أولية. |
| **تسليم Outbox الخارجي** | معطّل ما لم يُضبط رابط الويب هوك والسر معًا؛ لا يوجد مستقبل خارجي ولا واجهة dead-letter ولا عامل مطابقة بعد. |
| **ويب هوك الفيديو** | مسار Bunny webhook منفّذ ومختبر بالوحدة، لكن لا توجد جولة Bunny حية موثقة؛ الديمو يستخدم YouTube غير المدرج. |
| **أنواع التقدم** | فقط `ENTER_ASSIGNMENT` و`ENTER_EXAM` فعّالان. `COMPLETE_*` و`PASS_EXAM` و`SCORE_THRESHOLD` و`TIME_ELAPSED` والفتح اليدوي تبقى نقاط امتداد. |
| **تقييم الاختبارات** | لا يوجد عمود `feedback` في `ExamAttempt`؛ تظليل الإجابة مقابل المراجعة على مستوى الكلمة غير محفوظ بعد (شاشة النتيجة تستخدم جسرًا مجمّعًا صادقًا). |
| **المالية** | العمولة والأرصدة المعلقة/المتاحة والمدفوعات للمدرسين والكشوف المختومة والنزاعات وتصدير PDF/Excel غير منفذة. |
| **أدلة الأداء** | لم تُقس كامل مؤشرات Core Web Vitals ولا مصفوفة أحجام الشاشات الكاملة. |

---

## 8. كلمة ختامية

التدقيق الأصلي لا يزال في المستودع دون تعديل. وهذه هي الفكرة: **"قبل" علني، و"بعد" قابل للاختبار، والفجوات المتبقية مكتوبة.** يستطيع أي شخص مقارنة المستندين، وتشغيل المجموعات، وتحديد مقدار ما قطعه المشروع.

**الديمو الحي:** [sanad-edtech.vercel.app/demo](https://sanad-edtech.vercel.app/demo) · **المستودع:** [github.com/omarahameds2010-lab/sanad-edtech](https://github.com/omarahameds2010-lab/sanad-edtech)
