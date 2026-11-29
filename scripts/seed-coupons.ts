import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";

interface OfficialCouponDefinition {
  code: string;
  discountType: "PERCENTAGE";
  discountValue: number;
  maxDiscountPaise: null;
  minFeePaise: null;
  maxUses: null;
  expiresAt: null;
  isActive: true;
  description: string;
}

const OFFICIAL_COUPONS: OfficialCouponDefinition[] = [
  {
    code: "SIRT-20",
    discountType: "PERCENTAGE",
    discountValue: 20,
    maxDiscountPaise: null,
    minFeePaise: null,
    maxUses: null,
    expiresAt: null,
    isActive: true,
    description: "Official 20% OFF discount coupon (₹160 payable)",
  },
  {
    code: "HLT-10",
    discountType: "PERCENTAGE",
    discountValue: 10,
    maxDiscountPaise: null,
    minFeePaise: null,
    maxUses: null,
    expiresAt: null,
    isActive: true,
    description:
      "Official 10% OFF coupon (₹180 payable, requires an active Campus Ambassador referral code)",
  },
];

function loadSeedEnvironment(): "development" | "production" {
  const prismaEnv = process.env.PRISMA_ENV;
  if (prismaEnv !== "development" && prismaEnv !== "production") {
    throw new Error(
      "PRISMA_ENV must explicitly be set to 'development' or 'production' before seeding coupons."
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

async function seedOfficialCoupons() {
  const targetEnv = loadSeedEnvironment();
  const { prisma, getValidatedDatabaseUrl } = await import("../src/lib/prisma");

  const validatedUrl = getValidatedDatabaseUrl();
  const dbHost = new URL(validatedUrl).hostname;
  const officialCodes = OFFICIAL_COUPONS.map((c) => c.code);

  console.log(`\nSeeding official event coupons into [${targetEnv}] (${dbHost})...`);

  const summary = await prisma.$transaction(async (tx) => {
    // Preserve historical redemption records by deactivating obsolete coupons cleanly
    const deactivated = await tx.coupon.updateMany({
      where: {
        code: { notIn: officialCodes },
        isActive: true,
      },
      data: {
        isActive: false,
      },
    });

    const upsertedCodes: string[] = [];
    for (const def of OFFICIAL_COUPONS) {
      await tx.coupon.upsert({
        where: { code: def.code },
        create: {
          code: def.code,
          discountType: def.discountType,
          discountValue: def.discountValue,
          maxDiscountPaise: def.maxDiscountPaise,
          minFeePaise: def.minFeePaise,
          maxUses: def.maxUses,
          usedCount: 0,
          expiresAt: def.expiresAt,
          isActive: def.isActive,
          description: def.description,
        },
        update: {
          discountType: def.discountType,
          discountValue: def.discountValue,
          maxDiscountPaise: def.maxDiscountPaise,
          minFeePaise: def.minFeePaise,
          maxUses: def.maxUses,
          expiresAt: def.expiresAt,
          isActive: def.isActive,
          description: def.description,
        },
      });
      upsertedCodes.push(def.code);
    }

    const activeCoupons = await tx.coupon.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      select: {
        code: true,
        discountType: true,
        discountValue: true,
        usedCount: true,
        maxUses: true,
        expiresAt: true,
      },
    });

    return {
      deactivatedCount: deactivated.count,
      upsertedCodes,
      activeCoupons,
    };
  }, { maxWait: 15000, timeout: 30000 });

  console.log(`Deactivated obsolete active coupons: ${summary.deactivatedCount}`);
  console.log(`Active official coupons (${summary.activeCoupons.length}):`);
  for (const c of summary.activeCoupons) {
    console.log(
      `  - ${c.code}: ${c.discountValue}% (${c.discountType}), usedCount=${c.usedCount}, maxUses=${c.maxUses ?? "unlimited"}, expiresAt=${c.expiresAt ?? "none"}`
    );
  }
  console.log("Coupon seed complete.\n");
}

seedOfficialCoupons()
  .catch((err) => {
    const message = err instanceof Error ? err.message : "unknown error";
    const redacted = message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted]");
    console.error("Failed to seed official coupons:", redacted);
    process.exitCode = 1;
  })
  .finally(async () => {
    const { prisma } = await import("../src/lib/prisma");
    await prisma.$disconnect().catch(() => {});
  });
