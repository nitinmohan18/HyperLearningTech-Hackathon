-- Preserve historical sent EmailOutbox quota records even when test registrations are cleaned up
ALTER TABLE "EmailOutbox" DROP CONSTRAINT "EmailOutbox_registrationId_fkey";

ALTER TABLE "EmailOutbox" ALTER COLUMN "registrationId" DROP NOT NULL;

ALTER TABLE "EmailOutbox"
  ADD CONSTRAINT "EmailOutbox_registrationId_fkey"
  FOREIGN KEY ("registrationId") REFERENCES "Registration"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
