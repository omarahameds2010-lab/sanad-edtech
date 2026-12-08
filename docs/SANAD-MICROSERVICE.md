# SANAD RAG microservice

SANAD (سند) is an independent Arabic-first retrieval service (FastAPI + Qdrant +
SQLite) that the learning platform calls **server-to-server**. The platform never
shares a database with it and the browser never talks to it directly.

## Contract used by the LMS

| SANAD endpoint              | Used for                                       | LMS gateway                                |
| --------------------------- | ---------------------------------------------- | ------------------------------------------ |
| `GET /health`               | dependency-aware status (`qdrant_ok`, `db_ok`) | `GET /api/v1/sanad/status`                 |
| `POST /query/extractive`    | evidence retrieval, no LLM                     | `POST /api/v1/sanad/ask`                   |
| `POST /ingest`              | index teacher content / graded student work    | `POST /api/v1/sanad/ingest` (teacher)      |
| `POST /evaluate/submission` | rubric-aware suggested grading                 | `POST /api/v1/assignments/:id/evaluate-ai` |

`GET /api/v1/sanad/library` is LMS-only: it describes the branch scope from
`sanad.scope.ts` (8 branches, 35 sources) so the UI can show real counts.
`GET /api/v1/sanad/materials` lists the tenant registry and
`POST /api/v1/sanad/materials/:id/archive` hides a source from every LMS scope.
`POST /api/v1/sanad/courses/:courseId/sync` imports a teacher's published
course material without copy/paste (see below).

`X-API-Key` authenticates the LMS backend to SANAD. The key and base URL live
only in `apps/api/.env` (`SANAD_BASE_URL`, `SANAD_API_KEY`, `SANAD_TIMEOUT_MS`) and
are never sent to the browser.

## Code map

- `apps/api/src/modules/sanad/`
  - `sanad.client.ts` — typed HTTP client, retry/backoff, 4xx never retried.
  - `sanad.scope.ts` — the single source of truth mapping a UI branch to the
    explicit SANAD `source_ids` it may search. The client cannot widen scope.
  - `sanad.scope.service.ts` — merges the static library with the tenant's
    ingested material (RLS + per-student visibility).
  - `sanad.ingest.service.ts` — indexes teacher content and graded student
    work, records it in the registry, maps failures honestly.
  - `sanad.course-sync.service.ts` — reads the published lessons,
    assignments, and exam questions already saved in the LMS and indexes them;
    deterministic source ids make re-sync idempotent.
  - `sanad.registry.service.ts` — lists/archives the tenant's SANAD material.
  - `sanad.service.ts` — status probe + evidence facade; maps transport failures
    to `503` and payload rejections to `400`.
  - `sanad.controller.ts` — `GET v1/sanad/status`, `GET v1/sanad/library`,
    `POST v1/sanad/ask`, `POST v1/sanad/ingest`, `GET v1/sanad/materials`,
    `POST v1/sanad/materials/:id/archive`, `POST v1/sanad/courses/:courseId/sync`.
- `apps/web/app/components/sanad/` — shared console UI (both roles):
  - `SanadConsole` + `sanad-console.css` (full workspace)
  - `SanadPassageCard` (highlighting, clamping, score bar, citation copy)
  - `sanad-console-utils.ts` (pure helpers: Arabic normalization, query
    tokens, highlight segments, history, latency/status formatting)
  - `useSanadStatus` (shared status probe, optional polling)
  - `SanadServiceBadge` (live pill used in the console and the student drawer)
  - `SanadEvidenceDrawer` (compact collapsible evidence search inside the
    student assignment runner and the teacher grading workspace)
  - `SanadLibraryPanel` (teacher ingest form + material list; students see a
    read-only, privacy-filtered list)
- `apps/web/app/student/sanad/page.tsx` — student console (`سند` in the dock).
- `apps/web/app/teacher/sanad/page.tsx` — teacher console (`سند` in the rail).

The assignment-scoped endpoints (`/ask-sanad`, `/evaluate-ai`) remain for the
teacher grading workspace and reuse the same module. `POST /api/v1/sanad/ask`
is throttled to 20 requests/minute per IP on top of the global ceiling,
`POST /api/v1/sanad/ingest` to 10/minute, and the course sync to 3/minute.

## Console interaction

- Query words are highlighted in each passage using a presentation-only
  Arabic normalization (diacritics, alef/ya/ta-marbuta variants). This is a
  reading aid, not a morphological analyzer.
- Long passages clamp to six lines with «اقرأ المزيد»; the closest passage is
  tagged «الأقرب»; score bars are relative to the best passage in the result.
- Branch chips show real source counts from the library endpoint.
- Result headers show engine transparency (chunker, reranker, query expansion,
  no text generation) exactly as SANAD reports it.
- «تصدير Markdown» downloads the question, branch, engine info and every
  passage with its citation (`buildEvidenceMarkdown`, client-side only).
- Recent questions persist per role in `localStorage` (`sanad:history:*`).
- The console state is shareable: `?branch=nahw&q=...` restores the branch,
  prefills the question, and runs it once after login. «نسخ الرابط» copies the
  canonical URL of the current query.
- `/` focuses the ask field; `Esc` clears it.
- Light theme is scoped under `html[data-theme="light"] .sn`; animations honor
  `prefers-reduced-motion`.

## Student Help Dock and the ask panel (`apps/web`)

- `StudentHelpDock` mounts once in the student layout as a dictionary-style
  index tab at the page edge («اسأل سند»). The tab opens `SanadAskPanel`
  («كراسة س / ج»): a non-modal side sheet on desktop and a full-screen modal
  sheet below 1024px. The panel also links to the full `/student/sanad` console.
- Visibility is UI only: role `STUDENT`, an ACTIVE enrollment in one of Saleh
  Hussein's courses, and a student route that is not a timed exam. Nothing
  renders while auth or enrollments load, or on error.
- `EnrollmentItem` from `GET /api/v1/enrollments/me` carries no teacher
  identity. The dock therefore matches enrollment course slugs against
  `SALEH_COURSES` in `apps/web/app/teachers/[slug]/teacher-space-data.ts` — a
  stable slug config, never the display name. A teacher field on the
  enrollment response would replace this match.
- The panel reuses `api.askSanadEvidence` (`POST /api/v1/sanad/ask`) and shows
  only what it returns: the strongest passage stands in for «ج», the rest are
  numbered evidence cards. The contract has no course filter, so the panel
  makes no course-scope claim. Requests are abortable (`AbortController`) and
  Q&A stays in memory for the mounted panel only.
- The one-time margin note is remembered under
  `sanad.helpDock.introSeen.v1` in `localStorage` (a session fallback applies
  when storage is blocked).
- The WhatsApp tab from the original brief is not part of this work.

## Knowledge branches

`nahw`, `sarf`, `balagha`, `arood`, `adab`, `lugha`, `quran`, `sira` (plus `all`).
A branch with no genuine content is absent from the UI instead of returning
empty evidence. Unknown branches resolve to `[]` and never search everything.

## Running the service

SANAD lives in its own repository. From that checkout:

```powershell
.\.venv\Scripts\uvicorn.exe src.api.main:app --host 127.0.0.1 --port 8000
```

Its `.env` controls the embedding model (`EMBEDDING_MODEL=bge-m3` for the audited
corpus), the Qdrant location, and `SANAD_API_KEYS`. Point the LMS at it with
`SANAD_BASE_URL` and the matching `SANAD_API_KEY`.

The audited 39-source corpus is indexed in the **hierarchical** collection; the
`arabic` collection holds dev fixtures. The extractive client therefore defaults
to `chunker_type: "hierarchical"`.

## What SANAD can and cannot "learn"

SANAD is a retrieval system, not a trainable model in this integration:

- **Can:** index any text the LMS sends (`POST /ingest`) and retrieve it later
  with citations, including a bulk import of a published course's saved
  lessons, assignments, and exam questions. That is how it "learns" a
  teacher's lessons, assignments, exams, video transcripts, and graded student
  answers.
- **Cannot:** update its weights, remember a conversation, or delete vectors
  through the public API. Archiving removes a source from every LMS search
  scope, but the text stays in SANAD's own index.
- **Student style:** when a teacher grades a submission, the answer, score and
  feedback are ingested as a `STUDENT_WORK` source. Later queries can retrieve
  that student's style and progress. A student can only retrieve their OWN
  work (plus shared teacher content); staff can see the whole tenant.
- **Tenant isolation:** every source id is `lms_<tenantId>_<kind>_<rowId>`,
  the registry table is protected by RLS, and the LMS only ever sends the
  source ids the caller is allowed to search.

## LMS material registry (migration `20261207090000_sanad_knowledge_registry`)

`sanad_sources` is the LMS-side directory of everything ingested into SANAD:
tenantId, sourceId, kind (LESSON/ASSIGNMENT/EXAM/VIDEO/STUDENT_WORK), status
(PENDING/INGESTED/FAILED/ARCHIVED), title, branch hint, student/submission
links, chunk count and the last error. It has the standard FORCE RLS policy
set and an explicit `app_user` grant.

## Course-material sync (no manual paste)

`POST /api/v1/sanad/courses/:courseId/sync` is teacher-only and tenant-scoped.
It reads what is already saved in the LMS database:

- the published lessons of the course (title, description, video titles and
  descriptions);
- its published assignments (title, description, instructions);
- its published exams (title, description, instructions, question text and
  options).

Rules, deliberately conservative:

- the course itself must be **PUBLISHED**, and only PUBLISHED lessons,
  assignments, and exams are read; drafts are skipped and counted as `skipped`;
- **exam correct answers and explanations are never sent** to the shared
  library — only the question paper;
- resources (PDF links) carry no extracted text in this schema, so the feature
  does not claim to read PDFs; video text enters as saved title/description
  (there is no transcript column), not as audio transcription;
- each material is written sequentially; one failure is recorded per row and
  does not abort the rest of the course;
- source ids are `lms_<tenantId>_<kind>_<contentRowId>` (the content row, not
  the registry row), so re-running the sync overwrites the same SANAD source
  and never duplicates registry rows.

The teacher panel shows the real counts returned by the sync (`ingested`,
`failed`, `skipped`, `chunks`) and then reloads the registry. The action is
explicit: the text becomes searchable for the teacher's students in the `lms`
branch («مواد مساحتي»), exactly like a manual ingest.

## Verified live (7 December 2026)

- **Graded student work:** a fresh attempt for the demo student on
  «واجب المعرب والمبني من الأفعال» was submitted, graded by a temporary
  reviewer at 84/100, and the background ingest produced one `STUDENT_WORK`
  registry row (INGESTED, 1 chunk). The teacher and the author retrieved the
  passage from the `lms` branch; a second student in the same tenant retrieved
  zero passages (0 of 0). Cleanup removed the registry row, the attempt, the
  idempotency keys and the temporary accounts; the registry went back to 0.
- **Course sync:** Ahmed's published «اللغة العربية — تانية بكالوريا (ترم)»
  synced 3 materials (2 lessons + 1 exam, 3 chunks, 0 failed/skipped). A second
  sync kept the registry at 3 rows (idempotent), and an `lms` query for the
  exam question returned the exam source. The test rows were then removed and
  the registry returned to 0.
- The SANAD service's own vectors are not deleted by these cleanups; SANAD's
  public API exposes no vector deletion. Removing the registry row removes the
  source from every LMS scope, which is the isolation boundary the LMS controls.

## Honest limits

- The console is retrieval-only: it shows library passages with their real
  `source_id`/`chunk_id`, never a generated answer.
- SANAD suggests grades; the official score is approved by the teacher.
- Status is a point-in-time probe, not a monitoring system.
- The ask contract returns passages, not a written answer, streaming stages,
  or highlight offsets, so the ask panel has no inline citation markers: the
  evidence numbers follow SANAD's own result order.
