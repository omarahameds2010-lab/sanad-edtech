-- Tamper-evident audit log (hash chain), 12 December 2026.
--
-- Every new audit row stores the hash of the previous row for the same tenant
-- plus its own hash, so editing or deleting a row directly in the database
-- breaks the chain and is detected by GET /api/v1/admin/audit/verify.
--
-- `seq` is a global monotonic order (the chain is walked per tenant in that
-- order). Existing rows keep their data and start the chain with a null hash;
-- verification begins at the first hashed row.

ALTER TABLE "audit_logs"
  ADD COLUMN "seq" BIGSERIAL NOT NULL,
  ADD COLUMN "prevHash" TEXT,
  ADD COLUMN "entryHash" TEXT;

CREATE UNIQUE INDEX "audit_logs_seq_key" ON "audit_logs"("seq");
CREATE INDEX "audit_logs_tenantId_seq_idx" ON "audit_logs"("tenantId", "seq");
