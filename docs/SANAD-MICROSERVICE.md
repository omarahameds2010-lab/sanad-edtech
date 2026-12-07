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
  - `sanad.registry.service.ts` — lists/archives the tenant's SANAD material.
  - `sanad.service.ts` — status probe + evidence facade; maps transport failures
    to `503` and payload rejections to `400`.
  - `sanad.controller.ts` — `GET v1/sanad/status`, `GET v1/sanad/library`,
    `POST v1/sanad/ask`, `POST v1/sanad/ingest`, `GET v1/sanad/materials`,
    `POST v1/sanad/materials/:id/archive`.
- `apps/web/app/components/sanad/` — shared console UI (both roles):
  - `SanadConsole` + `sanad-console.css` (full workspace)
  - `SanadPassageCard` (highlighting, clamping, score bar, citation copy)
  - `sanad-console-utils.ts` (pure helpers: Arabic normalization, query
    tokens, highlight segments, history, latency/status formatting)
  - `useSanadStatus` (shared status probe, optional polling)
  - `SanadServiceBadge` (live pill used in the console, the teacher grading
    panel, and the student drawer)
  - `SanadEvidenceDrawer` (compact collapsible evidence search inside the
    student assignment runner)
  - `SanadLibraryPanel` (teacher ingest form + material list; students see a
    read-only, privacy-filtered list)
- `apps/web/app/student/sanad/page.tsx` — student console (`سند` in the dock).
- `apps/web/app/teacher/sanad/page.tsx` — teacher console (`سند` in the rail).

The assignment-scoped endpoints (`/ask-sanad`, `/evaluate-ai`) remain for the
teacher grading workspace and reuse the same module. `POST /api/v1/sanad/ask`
is throttled to 20 requests/minute per IP on top of the global ceiling, and
`POST /api/v1/sanad/ingest` to 10/minute.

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
- `/` focuses the ask field; `Esc` clears it.
- Light theme is scoped under `html[data-theme="light"] .sn`; animations honor
  `prefers-reduced-motion`.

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
  with citations. That is how it "learns" a teacher's lessons, assignments,
  exams, video transcripts, and graded student answers.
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

## Honest limits

- The console is retrieval-only: it shows library passages with their real
  `source_id`/`chunk_id`, never a generated answer.
- SANAD suggests grades; the official score is approved by the teacher.
- Status is a point-in-time probe, not a monitoring system.
