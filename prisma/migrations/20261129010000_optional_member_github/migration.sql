-- Additive / nullable migration: allow optional team member GitHub handles (NULL instead of placeholders)
-- and add index for quota-aware daily/monthly sent email counting.

ALTER TABLE "Participant"
  ALTER COLUMN "githubUsername" DROP NOT NULL,
  ALTER COLUMN "normalizedGithubUsername" DROP NOT NULL;

CREATE INDEX "EmailOutbox_status_sentAt_idx" ON "EmailOutbox"("status", "sentAt");
