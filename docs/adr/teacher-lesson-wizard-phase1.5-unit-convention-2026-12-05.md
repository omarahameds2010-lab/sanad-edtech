# ADR: Teacher lesson “unit” convention (Phase 1.5, no backend change)

**Date:** 2026-12-05  
**Status:** Accepted for UI convention; reorder risk noted.  
**Scope:** Frontend only. No Prisma model, endpoint, RLS, auth, or migration change.

## Context

SANAD backend stores a flat list of lessons per `Section`. `Assignment` and `Exam` each reference a separate `Lesson` (`assignment.lessonId`, `exam.lessonId`, `@unique`). `AssignmentService.createAssignment` requires `LessonType.ASSIGNMENT`. `ExamService.createExam` requires `LessonType.EXAM`. A `VIDEO` lesson cannot hold an assignment and exam in one backend row.

Phase 1 UI exposed assignment/exam steps only on matching lesson types. Phase 1.5 needs a teacher-facing unit model without changing backend.

## Decision

Teacher-facing convention:

> A **unit** = one `VIDEO` lesson plus any `ASSIGNMENT` and `EXAM` lessons that follow it in the same `Section`, ordered by `orderIndex`, until the next `VIDEO` lesson.

- Backend remains flat. No DB restructure.
- On a `VIDEO` lesson, “إنشاء واجب” / “إنشاء اختبار” create a sibling `ASSIGNMENT`/`EXAM` lesson in the same `sectionId`.
- Sibling title is editable; default title is `واجب: {videoTitle}` / `اختبار: {videoTitle}`.
- Sibling is inserted immediately after the current unit. The backend has `PATCH /api/v1/teacher/sections/:sectionId/lessons/reorder`, but current TEACHER policy does not include `reorder` on `lesson`. Phase 1.5 therefore renumbers with existing `PATCH /api/v1/teacher/lessons/:id` `orderIndex` updates (`lesson:update`). No backend/RLS change.
- Then UI opens `/teacher/lessons/:createdLessonId`, reusing existing `AssignmentLessonEditor` / `ExamLessonEditor`.
- Created sibling starts `DRAFT`; no `Assignment`/`Exam` is auto-published. `updateAssignment` / `updateExam` + `حفظ كمسودة`; `publishAssignment` / `publishExam` separate.
- No invented API. No backend change.

## Progression verification

Local disposable DB only. See verification notes in final Phase 1.5 report. Sequence tested or noted. If progression does not work, stop.

## Reorder risk

- `orderIndex` is not DB-unique. Reorder uses existing `reorderLessons`, which renumbers a whole section transactionally. Concurrent reorders or manual `orderIndex` edits can conflict.
- A new sibling inserted “right after” current unit changes `orderIndex` of following lessons. Student `getNextLesson` ordering and progression targets rely on `orderIndex`.
- `unlockType` / `unlockTargetId` store `Assignment.id` / `Exam.id`, not lesson id. Reordering does not rewrite unlock targets. If teachers reorder, unlock semantics remain target-based; “next lesson” for `getNextLesson` can change.
- `ENTER_ASSIGNMENT` / `ENTER_EXAM` must be configured against actual `Assignment.id` / `Exam.id`. `ENTER_ASSIGNMENT` typically unlocks a later `EXAM`; `ENTER_EXAM` unlocks the next lesson.
- `reorderLessons` is tenant-scoped server-side + RLS; no new reorder UI in Phase 1.5. But backend `PATCH .../lessons/reorder` currently requires `reorder` permission which TEACHER does not have; UI uses `PATCH /api/v1/teacher/lessons/:id` `orderIndex` instead. No backend change.
- If a unit is split across sections or `VIDEO` reorder separates siblings, the convention breaks. Teachers must keep unit siblings adjacent.

## Alternatives considered

1. Backend `Unit` table / `unitId`. Rejected: backend/DB change not authorized.
2. Assignment/exam on same `VIDEO` lesson. Rejected: backend `@unique` + `LessonType` checks.
3. `orderIndex` fractional insertion. Rejected: still non-unique; existing reorder endpoint.
4. Unit grouping computed client-side. Chosen; no backend truth.

## GATED

No reorder UI. No progression convention guarantee for non-adjacent siblings. No backend `unit` contract. `releaseAt` unaffected. `LESSON_LOCKED` server enforcement unaffected.
