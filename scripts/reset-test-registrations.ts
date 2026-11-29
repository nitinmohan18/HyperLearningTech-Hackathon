import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";

export interface CleanupParticipantSummary {
  email: string;
  fullName: string;
}

export interface CleanupEmailSummary {
  id: string;
  status: string;
  emailType: string;
  providerMessageId: string | null;
}

export interface CleanupRegistrationRecord {
  id: string;
  registrationNumber: string;
  teamName: string | null;
  status: string;
  couponId: string | null;
  couponCode: string | null;
  ambassadorId: string | null;
  idempotencyKey: string | null;
  createdAt: Date;
  participants: CleanupParticipantSummary[];
  payment: { id: string; status: string } | null;
  proposalFile: { id: string; storageKey: string } | null;
  emailOutbox: CleanupEmailSummary[];
  commission: { id: string } | null;
}

export interface CleanupSelectionOptions {
  includeRegNumbers?: string[];
  includeIds?: string[];
  excludeRegNumbers?: string[];
  excludeIds?: string[];
}

export interface CleanupClassification {
  approvedTestRegistrations: CleanupRegistrationRecord[];
  genuineRegistrations: CleanupRegistrationRecord[];
}

const TEST_REG_PREFIXES = ["HLT-TST-", "HLT-TEST-", "HLT-LOAD-"];
const TEST_IDEMPOTENCY_PREFIXES = [
  "idem_test_",
  "idem_opt_",
  "idem_dc_",
  "idem_u1_",
  "idem_u2_",
  "idem_load_",
  "idem_wp_",
  "idem_noprop_",
];
const SYNTHETIC_EMAIL_DOMAINS = [
  "@example.com",
  "@example.org",
  "@example.net",
  "@test.invalid",
  "@localhost",
];
const PROPOSAL_KEY_REGEX = /^proposals\/uploads\/[a-f0-9]{32,64}\.(pdf|pptx)$/i;

export function isSyntheticTestEmail(email: string): boolean {
  const lower = email.trim().toLowerCase();
  return SYNTHETIC_EMAIL_DOMAINS.some((domain) => lower.endsWith(domain));
}

export function isRealSentQuotaEmail(email: CleanupEmailSummary): boolean {
  return (
    email.status === "SENT" &&
    (!email.providerMessageId || !email.providerMessageId.startsWith("mock_"))
  );
}

export function classifyRegistrationsForCleanup(
  registrations: CleanupRegistrationRecord[],
  options: CleanupSelectionOptions = {}
): CleanupClassification {
  const includeRegSet = new Set(
    (options.includeRegNumbers ?? []).map((r) => r.trim().toUpperCase())
  );
  const includeIdSet = new Set((options.includeIds ?? []).map((id) => id.trim()));
  const excludeRegSet = new Set(
    (options.excludeRegNumbers ?? []).map((r) => r.trim().toUpperCase())
  );
  const excludeIdSet = new Set((options.excludeIds ?? []).map((id) => id.trim()));

  const approvedTestRegistrations: CleanupRegistrationRecord[] = [];
  const genuineRegistrations: CleanupRegistrationRecord[] = [];

  for (const reg of registrations) {
    const upperRegNum = reg.registrationNumber.trim().toUpperCase();
    if (excludeRegSet.has(upperRegNum) || excludeIdSet.has(reg.id)) {
      genuineRegistrations.push(reg);
      continue;
    }

    const explicitlyIncluded =
      includeRegSet.has(upperRegNum) || includeIdSet.has(reg.id);
    const hasTestPrefix = TEST_REG_PREFIXES.some((prefix) =>
      upperRegNum.startsWith(prefix)
    );
    const hasTestIdempotency = Boolean(
      reg.idempotencyKey &&
        TEST_IDEMPOTENCY_PREFIXES.some((prefix) =>
          reg.idempotencyKey!.startsWith(prefix)
        )
    );
    const hasOnlySyntheticEmails =
      reg.participants.length > 0 &&
      reg.participants.every((p) => isSyntheticTestEmail(p.email));

    if (
      explicitlyIncluded ||
      hasTestPrefix ||
      hasTestIdempotency ||
      hasOnlySyntheticEmails
    ) {
      approvedTestRegistrations.push(reg);
    } else {
      genuineRegistrations.push(reg);
    }
  }

  return { approvedTestRegistrations, genuineRegistrations };
}

function parseListArg(args: string[], prefix: string): string[] {
  const values: string[] = [];
  for (const arg of args) {
    if (arg.startsWith(prefix)) {
      const raw = arg.slice(prefix.length);
      for (const item of raw.split(",")) {
        const trimmed = item.trim();
        if (trimmed) values.push(trimmed);
      }
    }
  }
  return values;
}

function parseScalarArg(args: string[], prefix: string): string | null {
  for (const arg of args) {
    if (arg.startsWith(prefix)) {
      return arg.slice(prefix.length).trim() || null;
    }
  }
  return null;
}

function loadCleanupEnvironment(): "development" | "production" {
  const prismaEnv = process.env.PRISMA_ENV;
  if (prismaEnv !== "development" && prismaEnv !== "production") {
    throw new Error(
      "PRISMA_ENV must explicitly be set to 'development' or 'production' before running cleanup."
    );
  }

  if (prismaEnv === "development") {
    const devEnvPath = resolve(process.cwd(), ".env.development.local");
    if (existsSync(devEnvPath)) {
      const res = loadEnv({ path: devEnvPath, override: true });
      if (res.error) throw res.error;
    } else if (!process.env.DEV_DATABASE_URL && !process.env.DATABASE_URL) {
      throw new Error("Required environment file is missing: .env.development.local");
    }
    if (process.env.DEV_DATABASE_URL) {
      process.env.DATABASE_URL = process.env.DEV_DATABASE_URL;
    }
    if (process.env.DEV_EXPECTED_DATABASE_HOST) {
      process.env.EXPECTED_DATABASE_HOST = process.env.DEV_EXPECTED_DATABASE_HOST;
    }
  } else if (!process.env.VERCEL) {
    const prodEnvPath = resolve(process.cwd(), ".env");
    if (existsSync(prodEnvPath)) {
      loadEnv({ path: prodEnvPath, override: false });
    }
  }

  return prismaEnv;
}

function isB2Configured(): boolean {
  const keyId =
    process.env.B2_APPLICATION_KEY_ID ||
    process.env.B2_KEY_ID ||
    process.env.R2_ACCESS_KEY_ID;
  const applicationKey =
    process.env.B2_APPLICATION_KEY ||
    process.env.B2_SECRET_ACCESS_KEY ||
    process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.B2_BUCKET_NAME || process.env.R2_BUCKET_NAME;
  return Boolean(keyId && applicationKey && bucket);
}

async function main() {
  const args = process.argv.slice(2);
  const confirm = args.includes("--confirm");
  const skipB2 = args.includes("--skip-b2");
  const excludeGenuine =
    args.includes("--exclude-genuine") || args.includes("--reviewed-genuine");
  const prodConfirmHost = parseScalarArg(args, "--confirm-production=");

  const includeRegNumbers = parseListArg(args, "--include-reg=");
  const includeIds = parseListArg(args, "--include-id=");
  const excludeRegNumbers = parseListArg(args, "--exclude-reg=");
  const excludeIds = parseListArg(args, "--exclude-id=");

  const targetEnv = loadCleanupEnvironment();
  const { prisma, getValidatedDatabaseUrl } = await import("../src/lib/prisma");
  const { deleteObject } = await import("../src/lib/b2");

  const validatedUrl = getValidatedDatabaseUrl();
  const actualHost = new URL(validatedUrl).hostname;
  const expectedHost = (process.env.EXPECTED_DATABASE_HOST || "").trim();

  console.log("\n=======================================================");
  console.log("  HYPERLEARNINGTECH SAFE DATABASE CLEANUP UTILITY");
  console.log("=======================================================");
  console.log(`Environment      : ${targetEnv}`);
  console.log(`Database Host    : ${actualHost}`);
  console.log(`Expected Host    : ${expectedHost}`);
  console.log(`Mode             : ${confirm ? "EXECUTE (WRITE)" : "DRY-RUN (READ-ONLY)"}`);

  const allRegistrations = await prisma.registration.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      registrationNumber: true,
      teamName: true,
      status: true,
      couponId: true,
      couponCode: true,
      ambassadorId: true,
      idempotencyKey: true,
      createdAt: true,
      participants: {
        select: {
          email: true,
          fullName: true,
        },
      },
      payment: {
        select: {
          id: true,
          status: true,
        },
      },
      proposalFile: {
        select: {
          id: true,
          storageKey: true,
        },
      },
      emailOutbox: {
        select: {
          id: true,
          status: true,
          emailType: true,
          providerMessageId: true,
        },
      },
      commission: {
        select: {
          id: true,
        },
      },
    },
  });

  const { approvedTestRegistrations, genuineRegistrations } =
    classifyRegistrationsForCleanup(allRegistrations, {
      includeRegNumbers,
      includeIds,
      excludeRegNumbers,
      excludeIds,
    });

  const approvedIds = approvedTestRegistrations.map((r) => r.id);

  let participantCount = 0;
  let paymentCount = 0;
  let proposalCount = 0;
  let commissionCount = 0;
  let deletableEmailCount = 0;
  let preservedRealSentEmailCount = 0;
  const proposalKeys: string[] = [];
  const couponAdjustments = new Map<string, { code: string; decrement: number }>();

  for (const reg of approvedTestRegistrations) {
    participantCount += reg.participants.length;
    if (reg.payment) paymentCount += 1;
    if (reg.proposalFile) {
      proposalCount += 1;
      proposalKeys.push(reg.proposalFile.storageKey);
    }
    if (reg.commission) commissionCount += 1;

    for (const em of reg.emailOutbox) {
      if (isRealSentQuotaEmail(em)) {
        preservedRealSentEmailCount += 1;
      } else {
        deletableEmailCount += 1;
      }
    }

    if (reg.couponId && reg.status !== "DRAFT") {
      const code = reg.couponCode || reg.couponId;
      const prev = couponAdjustments.get(reg.couponId);
      couponAdjustments.set(reg.couponId, {
        code,
        decrement: (prev?.decrement ?? 0) + 1,
      });
    }
  }

  const [ambassadorCount, officialCoupons] = await Promise.all([
    prisma.ambassador.count(),
    prisma.coupon.findMany({
      where: { code: { in: ["SIRT-20", "HLT-10"] } },
      orderBy: { code: "asc" },
      select: { code: true, isActive: true, usedCount: true },
    }),
  ]);

  console.log("\n--- Inspection Summary ---");
  console.log(`Total registrations in DB           : ${allRegistrations.length}`);
  console.log(`Approved test registrations         : ${approvedTestRegistrations.length}`);
  console.log(`Genuine / unapproved registrations  : ${genuineRegistrations.length}`);
  console.log(`Test participants to delete         : ${participantCount}`);
  console.log(`Test payments to delete             : ${paymentCount}`);
  console.log(`Test proposal rows (and B2 keys)    : ${proposalCount}`);
  console.log(`Test commissions to delete          : ${commissionCount}`);
  console.log(`Unsent/mock test email jobs deleted : ${deletableEmailCount}`);
  console.log(
    `Real SENT emails preserved for quota: ${preservedRealSentEmailCount} (detached safely)`
  );
  console.log(`Ambassadors preserved               : ${ambassadorCount}`);
  console.log(
    `Official coupons preserved          : ${
      officialCoupons.map((c) => `${c.code}(used=${c.usedCount}, active=${c.isActive})`).join(", ") ||
      "none found"
    }`
  );

  if (couponAdjustments.size > 0) {
    console.log("Coupon usedCount decrements         :");
    for (const { code, decrement } of couponAdjustments.values()) {
      console.log(`  - ${code}: -${decrement}`);
    }
  }

  if (genuineRegistrations.length > 0) {
    console.log("\n[SAFETY NOTICE] Non-test / genuine registration records detected:");
    for (const g of genuineRegistrations.slice(0, 25)) {
      const domains = Array.from(
        new Set(
          g.participants.map((p) => {
            const parts = p.email.split("@");
            return parts[1] ? `@${parts[1]}` : "@unknown";
          })
        )
      ).join(", ");
      console.log(
        `  * ${g.registrationNumber} | team="${g.teamName || "-"}" | status=${g.status} | domains=${domains || "none"}`
      );
    }
    if (genuineRegistrations.length > 25) {
      console.log(`  ... and ${genuineRegistrations.length - 25} more.`);
    }
  }

  if (!confirm) {
    console.log("\nDry-run complete. Zero database or storage records were modified.");
    if (genuineRegistrations.length > 0) {
      console.log(
        "Note: Execution will refuse unless genuine records are reviewed and --exclude-genuine (or --exclude-reg=...) is explicitly supplied.\n"
      );
    }
    await prisma.$disconnect();
    return;
  }

  if (genuineRegistrations.length > 0 && !excludeGenuine) {
    console.error(
      "\nABORTED: Genuine registration records are present in the target database."
    );
    console.error(
      "Review the listed records and pass --exclude-genuine (plus --exclude-reg=... if needed) to preserve them and delete ONLY approved test registrations.\n"
    );
    await prisma.$disconnect();
    process.exit(1);
  }

  if (targetEnv === "production") {
    const normalizedExpected = expectedHost.replace("-pooler", "");
    const normalizedProvided = (prodConfirmHost || "").replace("-pooler", "");
    if (!prodConfirmHost || normalizedProvided !== normalizedExpected) {
      console.error(
        `\nABORTED: Production cleanup requires --confirm --confirm-production=${expectedHost}\n`
      );
      await prisma.$disconnect();
      process.exit(1);
    }
  }

  if (approvedIds.length === 0) {
    console.log("\nNo approved test registrations matched. Nothing to delete.\n");
    await prisma.$disconnect();
    return;
  }

  const deletedStats = await prisma.$transaction(
    async (tx) => {
      // 1. Preserve real Resend SENT email rows for quota accounting by detaching registrationId
      const detachedRealSent = await tx.emailOutbox.updateMany({
        where: {
          registrationId: { in: approvedIds },
          status: "SENT",
          OR: [
            { providerMessageId: null },
            { NOT: { providerMessageId: { startsWith: "mock_" } } },
          ],
        },
        data: {
          registrationId: null,
        },
      });

      // 2. Delete dependent child rows in strict dependency order
      const commissions = await tx.ambassadorCommission.deleteMany({
        where: { registrationId: { in: approvedIds } },
      });
      const proposals = await tx.proposalFile.deleteMany({
        where: { registrationId: { in: approvedIds } },
      });
      const payments = await tx.payment.deleteMany({
        where: { registrationId: { in: approvedIds } },
      });
      const deletedEmails = await tx.emailOutbox.deleteMany({
        where: { registrationId: { in: approvedIds } },
      });
      const participants = await tx.participant.deleteMany({
        where: { registrationId: { in: approvedIds } },
      });

      // 3. Reconcile coupon usage counts safely without altering coupon configurations
      for (const [couponId, { decrement }] of couponAdjustments.entries()) {
        const couponRow = await tx.coupon.findUnique({
          where: { id: couponId },
          select: { id: true, usedCount: true },
        });
        if (couponRow) {
          await tx.coupon.update({
            where: { id: couponId },
            data: {
              usedCount: Math.max(0, couponRow.usedCount - decrement),
            },
          });
        }
      }

      // 4. Finally delete approved test Registration rows
      const registrations = await tx.registration.deleteMany({
        where: { id: { in: approvedIds } },
      });

      return {
        detachedRealSent: detachedRealSent.count,
        commissions: commissions.count,
        proposals: proposals.count,
        payments: payments.count,
        deletedEmails: deletedEmails.count,
        participants: participants.count,
        registrations: registrations.count,
      };
    },
    { maxWait: 20000, timeout: 45000 }
  );

  // 5. Safely delete only verified Backblaze keys no longer referenced in ProposalFile
  let b2DeletedCount = 0;
  let b2SkippedCount = 0;
  if (proposalKeys.length > 0) {
    const validKeys = proposalKeys.filter((k) => PROPOSAL_KEY_REGEX.test(k));
    const stillReferenced =
      validKeys.length > 0
        ? await prisma.proposalFile.findMany({
            where: { storageKey: { in: validKeys } },
            select: { storageKey: true },
          })
        : [];
    const referencedSet = new Set(stillReferenced.map((r) => r.storageKey));
    const safeKeysToDelete = validKeys.filter((k) => !referencedSet.has(k));

    if (!skipB2 && isB2Configured() && safeKeysToDelete.length > 0) {
      for (const key of safeKeysToDelete) {
        await deleteObject(key);
        b2DeletedCount++;
      }
    } else {
      b2SkippedCount = proposalKeys.length;
    }
  }

  console.log("\n--- Cleanup Execution Complete ---");
  console.log(`Deleted registrations     : ${deletedStats.registrations}`);
  console.log(`Deleted participants      : ${deletedStats.participants}`);
  console.log(`Deleted payments          : ${deletedStats.payments}`);
  console.log(`Deleted proposal metadata : ${deletedStats.proposals}`);
  console.log(`Deleted commissions       : ${deletedStats.commissions}`);
  console.log(`Deleted unsent/mock emails: ${deletedStats.deletedEmails}`);
  console.log(`Preserved real SENT quota : ${deletedStats.detachedRealSent}`);
  console.log(
    `B2 proposal files deleted : ${b2DeletedCount}${b2SkippedCount > 0 ? ` (skipped ${b2SkippedCount}: B2 unconfigured or --skip-b2)` : ""}\n`
  );

  await prisma.$disconnect();
}

const isDirectExecution = Boolean(
  process.argv[1] && /reset-test-registrations\.(ts|js|mjs)$/i.test(process.argv[1])
);

if (isDirectExecution) {
  main().catch(async (err) => {
    const message = err instanceof Error ? err.message : "unknown error";
    const redacted = message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted]");
    console.error("Cleanup utility error:", redacted);
    process.exitCode = 1;
  });
}
