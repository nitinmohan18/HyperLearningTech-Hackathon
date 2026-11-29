import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd(), true);

// Force mock email delivery in load test — never hit real Resend quota or external mail servers
delete process.env.RESEND_API_KEY;

import { prisma } from "../src/lib/prisma";
import { checkRateLimit, pruneExpiredRateLimits } from "../src/lib/security";
import { normalizeEmail, normalizePhone, normalizeGithub } from "../src/lib/validations";
import { processEmailOutbox, getOrganizerEmails } from "../src/lib/email-outbox";
import { resolveRegistrationPricing } from "../src/lib/coupons";

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

interface StageReport {
  stage: string;
  totalOps: number;
  succeeded: number;
  expectedConflicts: number;
  unexpectedErrors: number;
  wallMs: number;
  p50Ms: number;
  p95Ms: number;
  cpuMs: number;
}

async function runConcurrentStage(
  stage: string,
  concurrency: number,
  worker: (index: number) => Promise<"ok" | "expected_conflict">
): Promise<StageReport> {
  const latencies: number[] = [];
  let succeeded = 0;
  let expectedConflicts = 0;
  let unexpectedErrors = 0;

  const cpuStart = process.cpuUsage();
  const wallStart = performance.now();

  await Promise.all(
    Array.from({ length: concurrency }, async (_, index) => {
      const opStart = performance.now();
      try {
        const outcome = await worker(index);
        if (outcome === "ok") succeeded++;
        else expectedConflicts++;
      } catch (err: any) {
        if (err?.code === "P2002" || err?.message === "COUPON_EXHAUSTED") {
          expectedConflicts++;
        } else {
          unexpectedErrors++;
          console.error(`[${stage}] Unexpected error #${index}:`, err?.message || err);
        }
      } finally {
        latencies.push(performance.now() - opStart);
      }
    })
  );

  const wallMs = performance.now() - wallStart;
  const cpuDiff = process.cpuUsage(cpuStart);
  const cpuMs = (cpuDiff.user + cpuDiff.system) / 1000;
  latencies.sort((a, b) => a - b);

  return {
    stage,
    totalOps: concurrency,
    succeeded,
    expectedConflicts,
    unexpectedErrors,
    wallMs: Math.round(wallMs),
    p50Ms: Math.round(percentile(latencies, 50)),
    p95Ms: Math.round(percentile(latencies, 95)),
    cpuMs: Math.round(cpuMs * 100) / 100,
  };
}

async function main() {
  const runTag = `LT${Date.now().toString(36).toUpperCase()}`;
  const createdRegIds: string[] = [];
  const createdCouponIds: string[] = [];
  const createdAmbIds: string[] = [];
  const rateLimitKeys: string[] = [];

  console.log("\n=======================================================");
  console.log("  CONTROLLED CONCURRENCY & LOAD BENCHMARK (DEV NEON DB)");
  console.log("=======================================================\n");

  try {
    // Seed temporary ambassador and bounded coupon (maxUses = 10)
    const amb = await prisma.ambassador.create({
      data: {
        referralCode: `HLTCA${runTag.slice(-3)}`,
        fullName: "Load Test Ambassador",
        email: `load.amb.${Date.now()}@example.com`,
        isActive: true,
        commissionPaise: 3000,
      },
    });
    createdAmbIds.push(amb.id);

    const limitedCoupon = await prisma.coupon.create({
      data: {
        code: `LTCPN${runTag.slice(-4)}`,
        discountType: "FIXED_PAISE",
        discountValue: 4000,
        maxUses: 10,
        usedCount: 0,
        isActive: true,
      },
    });
    createdCouponIds.push(limitedCoupon.id);

    const reports: StageReport[] = [];

    // Helper: realistic atomic registration submission flow against Dev Neon DB
    let phoneSeq = Math.floor((Date.now() % 800000) * 100);
    const simulateRegistration = async (
      stagePrefix: string,
      idx: number,
      opts?: { forceSameUtr?: string; useLimitedCoupon?: boolean; useReferral?: boolean }
    ): Promise<"ok" | "expected_conflict"> => {
      const unique = `${runTag}_${stagePrefix}_${idx}`;
      const email = `load.${unique}@example.com`;
      const seqVal = ++phoneSeq;
      const phone = `+919${String(100000000 + (seqVal % 899999999)).slice(0, 9)}`;
      const github = `gh-${unique.toLowerCase()}`;
      const utr = opts?.forceSameUtr || `UTR${unique}`;

      const pricing = await resolveRegistrationPricing({
        originalFeePaise: 20000,
        rawCouponCode: opts?.useLimitedCoupon ? limitedCoupon.code : null,
        rawReferralCode: opts?.useReferral ? amb.referralCode : null,
      });

      if (!pricing.ok) {
        return "expected_conflict";
      }

      const organizerEmails = getOrganizerEmails();

      const reg = await prisma.$transaction(
        async (tx) => {
          if (pricing.coupon) {
            const claimed = await tx.coupon.updateMany({
              where: {
                id: pricing.coupon.id,
                isActive: true,
                usedCount: { lt: 10 },
              },
              data: { usedCount: { increment: 1 } },
            });
            if (claimed.count === 0) {
              throw new Error("COUPON_EXHAUSTED");
            }
          }

          const created = await tx.registration.create({
            data: {
              registrationNumber: `HLT-LT-${unique}`,
              type: "SQUAD",
              teamName: `Load Team ${unique}`,
              originalFeePaise: pricing.originalFeePaise,
              discountPaise: pricing.discountPaise,
              feePaise: pricing.finalPayablePaise,
              couponId: pricing.coupon?.id ?? null,
              couponCode: pricing.coupon?.code ?? null,
              ambassadorId: pricing.ambassador?.id ?? null,
              referralCode: pricing.ambassador?.referralCode ?? null,
              status: "SUBMITTED",
              submittedAt: new Date(),
              idempotencyKey: `idem_${unique}`,
            },
          });

          await tx.participant.createMany({
            data: [
              {
                registrationId: created.id,
                role: "LEADER",
                fullName: `Load Lead ${idx}`,
                email,
                normalizedEmail: normalizeEmail(email),
                phone,
                normalizedPhone: normalizePhone(phone),
                college: "Load Institute",
                githubUsername: github,
                normalizedGithubUsername: normalizeGithub(github),
                sortOrder: 0,
              },
            ],
          });

          await tx.payment.create({
            data: {
              registrationId: created.id,
              expectedPaise: pricing.finalPayablePaise,
              transactionReference: utr,
              activeTransactionReference: utr.toUpperCase(),
              status: "PENDING",
            },
          });

          await tx.emailOutbox.createMany({
            data: [
              {
                registrationId: created.id,
                recipient: email,
                emailType: "PARTICIPANT_ACK",
                payload: {
                  registrationNumber: created.registrationNumber,
                  type: "SQUAD",
                  teamName: created.teamName,
                  leaderName: `Load Lead ${idx}`,
                  feeFormatted: `₹${pricing.finalPayablePaise / 100}`,
                },
                status: "PENDING",
              },
              ...organizerEmails.map((org) => ({
                registrationId: created.id,
                recipient: org,
                emailType: "OWNER_NOTICE" as const,
                payload: {
                  registrationNumber: created.registrationNumber,
                  type: "SQUAD",
                  teamName: created.teamName,
                  feeFormatted: `₹${pricing.finalPayablePaise / 100}`,
                  submittedAt: new Date().toISOString(),
                  participants: [],
                  adminUrl: "https://hackathon.hyperlearningtech.in/admin/registrations",
                },
                status: "PENDING" as const,
              })),
            ],
          });

          return created;
        },
        { maxWait: 30000, timeout: 45000 }
      );

      createdRegIds.push(reg.id);
      return "ok";
    };

    // Stage 1: 50 concurrent mixed pricing registrations (normal + referral + coupon race)
    reports.push(
      await runConcurrentStage("Stage 1: 50 Concurrent Mixed + Coupon Race", 50, async (i) =>
        simulateRegistration("S50", i, {
          useLimitedCoupon: i < 25,
          useReferral: i >= 20,
        })
      )
    );

    const reloadedCoupon = await prisma.coupon.findUnique({ where: { id: limitedCoupon.id } });
    console.log(
      `  Coupon atomic count check: usedCount=${reloadedCoupon?.usedCount} / maxUses=${reloadedCoupon?.maxUses}`
    );

    // Stage 2: 100 concurrent operations including duplicate UTR race + repeated verification idempotency + rate limits
    const sharedUtr = `SHAREDUTR${runTag}`;
    const idempotencyKeyReg = await prisma.registration.create({
      data: {
        registrationNumber: `HLT-LT-VER-${runTag}`,
        type: "SQUAD",
        teamName: "Repeated Verify Team",
        originalFeePaise: 20000,
        discountPaise: 2000,
        feePaise: 18000,
        ambassadorId: amb.id,
        referralCode: amb.referralCode,
        status: "SUBMITTED",
        submittedAt: new Date(),
        idempotencyKey: `idem_ver_${runTag}`,
      },
    });
    createdRegIds.push(idempotencyKeyReg.id);
    const verPayment = await prisma.payment.create({
      data: {
        registrationId: idempotencyKeyReg.id,
        expectedPaise: 18000,
        transactionReference: `VERUTR${runTag}`,
        activeTransactionReference: `VERUTR${runTag}`,
        status: "PENDING",
      },
    });

    reports.push(
      await runConcurrentStage(
        "Stage 2: 100 Concurrent Mixed (UTR Race, Repeated Verify, Rate Limit)",
        100,
        async (i) => {
          if (i < 20) {
            // 20 concurrent attempts racing on the exact same UTR
            return simulateRegistration("S100U", i, { forceSameUtr: sharedUtr });
          }
          if (i < 35) {
            // 15 concurrent repeated payment verifications
            await prisma.$transaction(async (tx) => {
              await tx.payment.update({
                where: { id: verPayment.id },
                data: { status: "VERIFIED", verifiedAt: new Date() },
              });
              await tx.registration.update({
                where: { id: idempotencyKeyReg.id },
                data: { status: "CONFIRMED", confirmedAt: new Date() },
              });
              await tx.ambassadorCommission.upsert({
                where: { registrationId: idempotencyKeyReg.id },
                create: {
                  ambassadorId: amb.id,
                  registrationId: idempotencyKeyReg.id,
                  referralCode: amb.referralCode,
                  amountPaise: amb.commissionPaise,
                  status: "PENDING",
                },
                update: {},
              });
            }, { maxWait: 30000, timeout: 45000 });
            return "ok";
          }
          if (i < 55) {
            // 20 concurrent rate-limit checks against one IP key (limit 10)
            const key = `lt_burst:${runTag}`;
            rateLimitKeys.push(key);
            const res = await checkRateLimit(key, 10, 60);
            return res.allowed ? "ok" : "expected_conflict";
          }
          return simulateRegistration("S100R", i, { useReferral: i % 2 === 0 });
        }
      )
    );

    const commissionsCount = await prisma.ambassadorCommission.count({
      where: { registrationId: idempotencyKeyReg.id },
    });
    console.log(`  Repeated verification commission rows: ${commissionsCount} (expected 1)`);

    // Stage 3: 200 concurrent rate-limited & DB pool checks + outbox processing
    reports.push(
      await runConcurrentStage("Stage 3: 200 Concurrent DB & Email Outbox Burst", 200, async (i) => {
        if (i < 160) {
          const key = `lt_200_${i % 20}:${runTag}`;
          rateLimitKeys.push(key);
          const r = await checkRateLimit(key, 5, 60);
          return r.allowed ? "ok" : "expected_conflict";
        }
        if (i < 185) {
          return simulateRegistration("S200", i, { useReferral: i % 2 === 0 });
        }
        await processEmailOutbox(createdRegIds[i % Math.max(1, createdRegIds.length)]);
        return "ok";
      })
    );

    console.log("\nLoad Benchmark Summary:");
    console.table(reports);

    const anyUnexpected = reports.some((r) => r.unexpectedErrors > 0);
    if (anyUnexpected || (reloadedCoupon?.usedCount ?? 0) > 10 || commissionsCount !== 1) {
      process.exitCode = 1;
    }
  } finally {
    // Clean up all synthetic load-test records
    if (createdRegIds.length > 0) {
      await prisma.ambassadorCommission
        .deleteMany({ where: { registrationId: { in: createdRegIds } } })
        .catch(() => {});
      await prisma.registration
        .deleteMany({ where: { id: { in: createdRegIds } } })
        .catch(() => {});
    }
    if (createdAmbIds.length > 0) {
      await prisma.ambassador
        .deleteMany({ where: { id: { in: createdAmbIds } } })
        .catch(() => {});
    }
    if (createdCouponIds.length > 0) {
      await prisma.coupon
        .deleteMany({ where: { id: { in: createdCouponIds } } })
        .catch(() => {});
    }
    if (rateLimitKeys.length > 0) {
      await prisma.rateLimit
        .deleteMany({ where: { key: { in: Array.from(new Set(rateLimitKeys)) } } })
        .catch(() => {});
    }
    await pruneExpiredRateLimits().catch(() => {});
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Load test fatal error:", err);
  process.exit(1);
});
