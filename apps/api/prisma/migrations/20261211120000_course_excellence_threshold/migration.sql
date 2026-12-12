-- Course-level excellence star threshold.
--
-- A station earns its gold star only when the student's recorded best
-- homework score and best exam score average at or above this percentage.
-- The default (85) matches the product decision; teachers can tune it per
-- course. Existing rows keep their current behaviour without a backfill.
ALTER TABLE "courses"
  ADD COLUMN "excellenceThreshold" INTEGER NOT NULL DEFAULT 85;
