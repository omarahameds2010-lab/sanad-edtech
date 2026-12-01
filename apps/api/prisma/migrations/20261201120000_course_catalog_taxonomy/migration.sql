-- Public catalog taxonomy. Both columns are nullable so existing rows and
-- teacher-authored drafts keep working; the catalog hides unknown values
-- instead of guessing them.
ALTER TABLE "courses"
  ADD COLUMN "subject" TEXT,
  ADD COLUMN "term" TEXT;

CREATE INDEX "courses_tenantId_subject_idx" ON "courses"("tenantId", "subject");
CREATE INDEX "courses_tenantId_term_idx" ON "courses"("tenantId", "term");
