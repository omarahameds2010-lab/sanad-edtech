-- Certificate source + one active automatic certificate per student/course.
--
-- Automatic issuance runs after every completion event (lesson finished,
-- exam graded, assignment graded), so two events can race. The application
-- check is not enough under concurrency: this partial unique index makes the
-- second AUTO INSERT fail instead of duplicating the certificate.
--
-- Manual issuance is deliberately not constrained: a teacher may re-issue a
-- certificate by hand. Existing rows are MANUAL.

ALTER TABLE "certificates" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'MANUAL';

CREATE UNIQUE INDEX "certificates_active_auto_student_course_key"
ON "certificates" ("tenantId", "courseId", "studentUserId")
WHERE "status" = 'ISSUED' AND "source" = 'AUTO' AND "studentUserId" IS NOT NULL;
