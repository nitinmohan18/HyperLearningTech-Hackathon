-- Additive migration for production hardening:
-- 1. Enforce unique active UTR at PostgreSQL level to prevent concurrent duplicate UTR race conditions
-- 2. Add indexes for admin sorting, payment lookup, and email outbox lease recovery

ALTER TABLE "Payment" ADD COLUMN "activeTransactionReference" TEXT;

UPDATE "Payment" p
SET "activeTransactionReference" = UPPER(BTRIM(p."transactionReference"))
FROM "Registration" r
WHERE p."registrationId" = r."id"
  AND p."transactionReference" IS NOT NULL
  AND BTRIM(p."transactionReference") <> ''
  AND p."status" <> 'REJECTED'
  AND r."status" NOT IN ('CANCELLED', 'PAYMENT_REJECTED');

CREATE UNIQUE INDEX "Payment_activeTransactionReference_key" ON "Payment"("activeTransactionReference");
CREATE INDEX "Payment_transactionReference_idx" ON "Payment"("transactionReference");
CREATE INDEX "Registration_submittedAt_idx" ON "Registration"("submittedAt");
CREATE INDEX "EmailOutbox_status_createdAt_idx" ON "EmailOutbox"("status", "createdAt");
