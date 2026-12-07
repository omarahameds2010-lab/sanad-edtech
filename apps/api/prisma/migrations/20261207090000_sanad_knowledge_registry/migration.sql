-- SANAD knowledge registry (LMS side).
--
-- SANAD is an independent retrieval service with no shared database. The LMS
-- therefore keeps this directory of every source it has ingested so it can
-- resolve, server-side, which source_ids a caller is allowed to search.
-- The table is tenant-scoped and protected by the same RLS policy set as
-- every other tenant table (FORCE ROW LEVEL SECURITY).

-- CreateEnum
CREATE TYPE "SanadSourceKind" AS ENUM ('LESSON', 'ASSIGNMENT', 'EXAM', 'VIDEO', 'STUDENT_WORK');

-- CreateEnum
CREATE TYPE "SanadSourceStatus" AS ENUM ('PENDING', 'INGESTED', 'FAILED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "sanad_sources" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "kind" "SanadSourceKind" NOT NULL,
    "status" "SanadSourceStatus" NOT NULL DEFAULT 'PENDING',
    "title" TEXT NOT NULL,
    "branch" TEXT,
    "courseId" TEXT,
    "lessonId" TEXT,
    "studentId" TEXT,
    "submissionId" TEXT,
    "createdBy" TEXT NOT NULL,
    "chunks" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sanad_sources_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sanad_sources_sourceId_key" ON "sanad_sources"("sourceId");

-- CreateIndex
CREATE INDEX "sanad_sources_tenantId_idx" ON "sanad_sources"("tenantId");

-- CreateIndex
CREATE INDEX "sanad_sources_tenantId_kind_idx" ON "sanad_sources"("tenantId", "kind");

-- CreateIndex
CREATE INDEX "sanad_sources_tenantId_studentId_idx" ON "sanad_sources"("tenantId", "studentId");

-- AddForeignKey
ALTER TABLE "sanad_sources" ADD CONSTRAINT "sanad_sources_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Row Level Security — same tenant-isolation policy set as every other table
-- (conventions in 20261016000000_rls_hardening). FORCE so the owner cannot
-- bypass it either.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text := 'sanad_sources';
BEGIN
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
  EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_select_policy', t);
  EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_insert_policy', t);
  EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_update_policy', t);
  EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_delete_policy', t);
  EXECUTE format(
    'CREATE POLICY %I ON %I FOR SELECT USING ("tenantId" = current_setting(''app.tenant_id'', true))',
    t || '_select_policy', t);
  EXECUTE format(
    'CREATE POLICY %I ON %I FOR INSERT WITH CHECK ("tenantId" = current_setting(''app.tenant_id'', true))',
    t || '_insert_policy', t);
  EXECUTE format(
    'CREATE POLICY %I ON %I FOR UPDATE USING ("tenantId" = current_setting(''app.tenant_id'', true)) WITH CHECK ("tenantId" = current_setting(''app.tenant_id'', true))',
    t || '_update_policy', t);
  EXECUTE format(
    'CREATE POLICY %I ON %I FOR DELETE USING ("tenantId" = current_setting(''app.tenant_id'', true))',
    t || '_delete_policy', t);
END $$;

-- Runtime grants: the hardening migration's "ALL TABLES" grant only covered
-- tables that existed then. Grant explicitly while app_user exists.
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'app_user') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON "sanad_sources" TO app_user';
  ELSE
    RAISE NOTICE 'RLS: app_user does not exist — grant sanad_sources manually when the role is created';
  END IF;
END $$;
