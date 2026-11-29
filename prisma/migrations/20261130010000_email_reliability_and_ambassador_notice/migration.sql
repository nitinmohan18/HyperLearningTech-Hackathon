-- Add admin notification type for instant Campus Ambassador activation and provider/fallback durability fields
ALTER TYPE "EmailType" ADD VALUE IF NOT EXISTS 'AMBASSADOR_NOTICE';

ALTER TABLE "EmailOutbox"
  ADD COLUMN IF NOT EXISTS "providerUsed" TEXT NOT NULL DEFAULT 'RESEND',
  ADD COLUMN IF NOT EXISTS "ambiguousOutcome" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "recipientAttemptIndex" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS "EmailOutbox_status_providerUsed_sentAt_idx"
  ON "EmailOutbox"("status", "providerUsed", "sentAt");
