# SANAD RAG microservice

SANAD (سند) is an independent Arabic-first retrieval service (FastAPI + Qdrant +
SQLite) that the learning platform calls **server-to-server**. The platform never
shares a database with it and the browser never talks to it directly.

## Contract used by the LMS

| SANAD endpoint              | Used for                                       | LMS gateway                                |
| --------------------------- | ---------------------------------------------- | ------------------------------------------ |
| `GET /health`               | dependency-aware status (`qdrant_ok`, `db_ok`) | `GET /api/v1/sanad/status`                 |
| `POST /query/extractive`    | evidence retrieval, no LLM                     | `POST /api/v1/sanad/ask`                   |
| `POST /evaluate/submission` | rubric-aware suggested grading                 | `POST /api/v1/assignments/:id/evaluate-ai` |

`GET /api/v1/sanad/library` is LMS-only: it describes the branch scope from
`sanad.scope.ts` (8 branches, 35 sources) so the UI can show real counts.

`X-API-Key` authenticates the LMS backend to SANAD. The key and base URL live
only in `apps/api/.env` (`SANAD_BASE_URL`, `SANAD_API_KEY`, `SANAD_TIMEOUT_MS`) and
are never sent to the browser.

## Code map

- `apps/api/src/modules/sanad/`
  - `sanad.client.ts` — typed HTTP client, retry/backoff, 4xx never retried.
  - `sanad.scope.ts` — the single source of truth mapping a UI branch to the
    explicit SANAD `source_ids` it may search. The client cannot widen scope.
  - `sanad.service.ts` — status probe + evidence facade; maps transport failures
    to `503` and payload rejections to `400`.
  - `sanad.controller.ts` — `GET v1/sanad/status`, `POST v1/sanad/ask`.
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
- `apps/web/app/student/sanad/page.tsx` — student console (`سند` in the dock).
- `apps/web/app/teacher/sanad/page.tsx` — teacher console (`سند` in the rail).

The assignment-scoped endpoints (`/ask-sanad`, `/evaluate-ai`) remain for the
teacher grading workspace and reuse the same module. `POST /api/v1/sanad/ask`
is throttled to 20 requests/minute per IP on top of the global ceiling.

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

## Honest limits

- The console is retrieval-only: it shows library passages with their real
  `source_id`/`chunk_id`, never a generated answer.
- SANAD suggests grades; the official score is approved by the teacher.
- Status is a point-in-time probe, not a monitoring system.
