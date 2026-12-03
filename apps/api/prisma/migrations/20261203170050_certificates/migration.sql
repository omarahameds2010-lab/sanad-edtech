-- CreateEnum
CREATE TYPE "CertificateStatus" AS ENUM ('ISSUED', 'REVOKED');

-- CreateTable
CREATE TABLE "certificates" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "studentUserId" TEXT,
    "studentName" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "performanceLevel" TEXT NOT NULL DEFAULT 'gold',
    "courseLevel" TEXT NOT NULL DEFAULT '1',
    "status" "CertificateStatus" NOT NULL DEFAULT 'ISSUED',
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "createdById" TEXT,

    CONSTRAINT "certificates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "certificates_code_key" ON "certificates"("code");

-- CreateIndex
CREATE INDEX "certificates_tenantId_idx" ON "certificates"("tenantId");

-- CreateIndex
CREATE INDEX "certificates_courseId_idx" ON "certificates"("courseId");

-- CreateIndex
CREATE INDEX "certificates_status_idx" ON "certificates"("status");

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_studentUserId_fkey" FOREIGN KEY ("studentUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Row Level Security — the same tenant-isolation policy set as every other
-- table (conventions documented in 20261016000000_rls_hardening). FORCE so
-- even the table owner cannot bypass it.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text := 'certificates';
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
-- the tables that existed back then. Grant explicitly while app_user exists.
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'app_user') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON "certificates" TO app_user';
  ELSE
    RAISE NOTICE 'RLS: app_user does not exist — grant certificates manually when the role is created';
  END IF;
END $$;
