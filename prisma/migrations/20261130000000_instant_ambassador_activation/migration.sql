-- Support instant Campus Ambassador activation metadata, duplicate phone guard, idempotency, and confirmation emails
ALTER TYPE "EmailType" ADD VALUE IF NOT EXISTS 'AMBASSADOR_WELCOME';

ALTER TABLE "Ambassador"
  ADD COLUMN "whatsapp" TEXT,
  ADD COLUMN "normalizedWhatsapp" TEXT,
  ADD COLUMN "background" TEXT,
  ADD COLUMN "organization" TEXT,
  ADD COLUMN "idempotencyKey" TEXT;

CREATE UNIQUE INDEX "Ambassador_normalizedWhatsapp_key" ON "Ambassador"("normalizedWhatsapp");
CREATE UNIQUE INDEX "Ambassador_idempotencyKey_key" ON "Ambassador"("idempotencyKey");
