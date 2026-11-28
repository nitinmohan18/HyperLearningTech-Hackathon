-- Non-destructive additive change: allow optional project proposal metadata fields to be NULL
ALTER TABLE "Registration"
  ALTER COLUMN "projectTitle" DROP NOT NULL,
  ALTER COLUMN "techStack" DROP NOT NULL,
  ALTER COLUMN "problemStatement" DROP NOT NULL,
  ALTER COLUMN "existingCodeDisclosure" DROP NOT NULL,
  ALTER COLUMN "aiUsageDisclosure" DROP NOT NULL;
