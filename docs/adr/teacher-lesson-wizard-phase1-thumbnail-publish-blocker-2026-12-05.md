# ADR: Phase 1 course publish blocker — `thumbnailUrl` image source

**Date:** 2026-12-05  
**Status:** Superseded / historical Phase 1 note — current web `CoverPicker` + `thumbnailUrl` resolve it (see `docs/CURRENT-STATE.md`; no backend validation change was made)
**Scope:** Phase 1 only; no backend/DB change made. Frontend-only constraint preserved.

## Context

`CoursesService.publishCourse` requires a non-empty `thumbnailUrl`:

- `apps/api/src/modules/courses/courses.service.ts:400-402`
- `if (!course.thumbnailUrl) errors.push("Course must have a thumbnail");`
- On failure: `throw new BadRequestException({ message: "Course cannot be published", errors })` (`courses.service.ts:421-423`)

It also requires title, `shortDescription`, at least one section, at least one `PUBLISHED` lesson, and `currency` for paid courses (`courses.service.ts:388-419`).

Current web state:

- `apps/web/app/teacher/courses/new/page.tsx` does not send `thumbnailUrl`.
- `apps/web/app/lib/api.ts` `CreateCourseInput` has no `thumbnailUrl`.
- `apps/web` `updateTeacherCourse` type is `Partial<CreateCourseInput>`, so it cannot type `thumbnailUrl`, although backend `PATCH /api/v1/teacher/courses/:id` supports `thumbnailUrl` (`apps/api/src/modules/courses/dto/create-course.dto.ts:125-129`; `CoursesService.updateCourse` `courses.service.ts:326-343`).
- No image upload endpoint exists. `apps/web/app/components/upload/ThumbnailUploader.tsx` targets `/api/teacher/thumbnail/upload-url`, which is not present in `apps/api`.
- Phase 1 did not add a file upload control, placeholder, fake image, or backend change.

## Verified on local disposable DB

Disposable DB `phase1_disposable`, no production, no real data. Real API on `localhost:3003`. No production writes.

Created a teacher, course, section, video lesson, assignment-type lesson + assignment, exam-type lesson + exam + MCQ, then published one lesson.

Original `POST /api/v1/teacher/courses/:courseId/publish` without `thumbnailUrl`:

```json
HTTP 400
{
  "message": "Course cannot be published",
  "errors": ["Course must have a thumbnail"]
}
```

Verified `PATCH /api/v1/teacher/courses/:courseId` can set `thumbnailUrl` manually via API:

```json
{
  "title": "Phase 1 Disposable Course",
  "shortDescription": "Disposable short description",
  "thumbnailUrl": "https://example.com/thumbnail.jpg",
  "visibility": "PUBLIC"
}
```

Then `POST .../publish` returned `HTTP 201` with `status: "PUBLISHED"`.

**But Phase 1 web does not expose a `thumbnailUrl` control.** `shortDescription` is now editable in Phase 1 via existing `updateTeacherCourse`, and `shortDescription` is sent. `thumbnailUrl` is not.

## Problem

A teacher can complete Phase 1 in web without being able to set `thumbnailUrl`. `POST /api/v1/teacher/courses/:courseId/publish` then returns `Course must have a thumbnail`. There is no image source in current web. We cannot satisfy publish by frontend-only without inventing an image source or changing backend validation.

## Constraint check

- No backend validation change made.
- No image source added.
- No file upload.
- No new dependency.
- No fake state.
- Stop on this part only; Phase 1 course map + wizard shell + `shortDescription` editing proceeds.

## Options

1. **Surface existing `thumbnailUrl` string + `updateTeacherCourse`.**  
   Add `thumbnailUrl?: string` to web `CreateCourseInput`, add a `thumbnailUrl` field on course editing, call existing `PATCH /api/v1/teacher/courses/:id`. No backend change. Requires a real image URL supplied by teacher/Omar. But no image upload; no validation that URL points to a real image in app. **Not implemented in Phase 1.**

2. **Stop on thumbnail part.**  
   Keep current UI, show `thumbnailUrl` missing in pre-publish summary, don't publish course. **Current choice.**

3. **Backend validation change.**  
   Relax `Course must have a thumbnail`. Not authorized in Phase 1; **rejected**. Would require separate ADR + Omar. No backend change.

4. **Hosted thumbnail/image storage.**  
   Use existing `ThumbnailUploader`; currently broken endpoint. Not authorized; **stop**. No new dependency; no hosted storage. Needs Omar.

5. **Use existing `Course.thumbnailUrl` set at course creation.**  
   `POST /api/v1/teacher/courses` backend accepts `thumbnailUrl`, but web `CreateCourseInput` doesn't. Not image source. Not implemented. Could extend type + field, but no upload.

## Decision

**Stop on the `thumbnailUrl` publish blocker part.** Do not change backend. Do not add controls for anything not built. Phase 1 proceeds with pre-publish summary showing `thumbnailUrl` missing and `updateTeacherCourse` used for `title`, `shortDescription`, `visibility`, `grade`.

**Waiting for Omar:** choose Option 1 (surface existing `thumbnailUrl` string) vs Option 2 (stop) vs future approved image storage vs reject `thumbnailUrl` requirement in a separate backend ADR. Also confirm no new dependency.

## References

- `apps/api/src/modules/courses/courses.service.ts`
- `apps/api/src/modules/courses/dto/create-course.dto.ts`
- `apps/web/app/lib/api.ts`
- `apps/web/app/teacher/courses/new/page.tsx`
- `apps/web/app/teacher/courses/[id]/page.tsx`
- `apps/web/app/components/upload/ThumbnailUploader.tsx`
