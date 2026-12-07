-- In-platform notifications (2026-12-07).
--
-- One row per student per event. Tenant-scoped and protected by FORCE ROW
-- LEVEL SECURITY plus explicit app_user grants, exactly like every other
-- tenant table (conventions in 20261016000000_rls_hardening).

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('EXAM_GRADED', 'ASSIGNMENT_GRADED', 'CERTIFICATE_ISSUED', 'LESSON_PUBLISHED');

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "href" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notifications_tenantId_userId_createdAt_idx" ON "notifications"("tenantId", "userId", "createdAt");

-- CreateIndex
CREATE INDEX "notifications_tenantId_userId_readAt_idx" ON "notifications"("tenantId", "userId", "readAt");

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Row Level Security — same tenant-isolation policy set as every other table.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text := 'notifications';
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

-- Runtime grants (the hardening migration's ALL TABLES grant only covered the
-- tables that existed at the time).
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'app_user') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON "notifications" TO app_user';
  ELSE
    RAISE NOTICE 'RLS: app_user does not exist — grant notifications manually when the role is created';
  END IF;
END $$;
