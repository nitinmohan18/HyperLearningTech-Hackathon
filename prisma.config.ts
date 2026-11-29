import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";
import { defineConfig } from "prisma/config";

type TargetEnv = "development" | "preview" | "production";

const rawArgs = process.argv.slice(2);
const positionalArgs = rawArgs.filter((arg) => !arg.startsWith("-"));
const clientOnlySubcommands = new Set(["generate", "format", "validate", "version"]);
const isVersionOrHelpFlag =
  rawArgs.includes("-v") ||
  rawArgs.includes("--version") ||
  rawArgs.includes("-h") ||
  rawArgs.includes("--help");

const isCredentialFreeCommand =
  isVersionOrHelpFlag ||
  positionalArgs.some((arg) => clientOnlySubcommands.has(arg));

if (isCredentialFreeCommand) {
  const envLabel =
    process.env.VERCEL_ENV || process.env.PRISMA_ENV || process.env.NODE_ENV || "standalone";
  console.log(`Prisma client generation (${envLabel}): database credentials not required.`);
} else {
  const explicitPrismaEnv = process.env.PRISMA_ENV;
  const vercelEnv = process.env.VERCEL_ENV;

  if (vercelEnv === "preview" && explicitPrismaEnv === "production") {
    throw new Error(
      "Database isolation error: Vercel Preview cannot target the production PRISMA_ENV."
    );
  }

  const resolvedEnv =
    explicitPrismaEnv ||
    (vercelEnv === "preview" || vercelEnv === "development" || vercelEnv === "production"
      ? vercelEnv
      : undefined);

  if (
    resolvedEnv !== "development" &&
    resolvedEnv !== "preview" &&
    resolvedEnv !== "production"
  ) {
    throw new Error(
      "PRISMA_ENV must explicitly be set to 'development', 'preview', or 'production'."
    );
  }

  const targetEnv: TargetEnv = resolvedEnv;
  const isVercelBuildOrRuntime = Boolean(process.env.VERCEL);

  if (!isVercelBuildOrRuntime) {
    if (targetEnv === "development" || targetEnv === "preview") {
      const devEnvPath = resolve(process.cwd(), ".env.development.local");
      if (existsSync(devEnvPath)) {
        const result = loadEnv({ path: devEnvPath, override: true });
        if (result.error) {
          throw result.error;
        }
      } else if (!(process.env.DEV_DATABASE_URL && process.env.DEV_DIRECT_URL)) {
        throw new Error("Required environment file is missing: .env.development.local");
      }
    } else {
      const prodEnvPath = resolve(process.cwd(), ".env");
      if (existsSync(prodEnvPath)) {
        loadEnv({ path: prodEnvPath, override: false });
      }
    }
  }

  let databaseUrl: string | undefined;
  let directUrl: string | undefined;

  if (targetEnv === "development") {
    databaseUrl = process.env.DEV_DATABASE_URL || process.env.DATABASE_URL;
    directUrl = process.env.DEV_DIRECT_URL || process.env.DIRECT_URL;
  } else if (targetEnv === "preview") {
    if (process.env.DEV_DATABASE_URL || process.env.DEV_DIRECT_URL) {
      databaseUrl = process.env.DEV_DATABASE_URL;
      directUrl = process.env.DEV_DIRECT_URL;
    } else if (vercelEnv === "preview") {
      databaseUrl = process.env.DATABASE_URL;
      directUrl = process.env.DIRECT_URL;
    }
  } else {
    databaseUrl = process.env.DATABASE_URL;
    directUrl = process.env.DIRECT_URL;
  }

  if (!databaseUrl || !directUrl) {
    throw new Error(
      `DATABASE_URL and DIRECT_URL (or DEV_DATABASE_URL and DEV_DIRECT_URL) are required for ${targetEnv}.`
    );
  }

  let runtimeHost: string;
  let directHost: string;

  try {
    runtimeHost = new URL(databaseUrl).hostname;
    directHost = new URL(directUrl).hostname;
  } catch {
    throw new Error("Invalid URL format in DATABASE_URL or DIRECT_URL.");
  }

  // Compare base Neon hostnames by stripping '-pooler' prefix if present
  const runtimeBranch = runtimeHost.replace("-pooler", "");
  const directBranch = directHost.replace("-pooler", "");

  if (runtimeBranch !== directBranch) {
    throw new Error(
      "DATABASE_URL and DIRECT_URL point to different database branches."
    );
  }

  if (targetEnv === "preview") {
    const prodBlockedHost = (
      process.env.PROD_EXPECTED_DATABASE_HOST ||
      process.env.PRODUCTION_DATABASE_HOST ||
      ""
    )
      .trim()
      .replace("-pooler", "");
    if (prodBlockedHost && directBranch === prodBlockedHost) {
      throw new Error(
        "Database isolation error: Preview environment cannot target the production database branch."
      );
    }
  }

  const configuredExpectedHost =
    targetEnv === "production"
      ? process.env.EXPECTED_DATABASE_HOST
      : process.env.DEV_EXPECTED_DATABASE_HOST || process.env.EXPECTED_DATABASE_HOST;

  if (configuredExpectedHost) {
    const expectedBranch = configuredExpectedHost.trim().replace("-pooler", "");
    if (directBranch !== expectedBranch) {
      throw new Error(
        `Prisma branch validation failed for ${targetEnv}: resolved '${directBranch}', expected '${expectedBranch}'.`
      );
    }
  }

  // Populate standard variables for Prisma CLI commands
  process.env.DATABASE_URL = databaseUrl;
  process.env.DIRECT_URL = directUrl;

  console.log(`Prisma environment: ${targetEnv}`);
  console.log(`Database branch host: ${directHost}`);
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  ...(process.env.DIRECT_URL
    ? {
        datasource: {
          url: process.env.DIRECT_URL,
        },
      }
    : {}),
});
