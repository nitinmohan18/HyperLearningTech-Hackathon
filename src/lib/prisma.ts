import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../generated/prisma/client";

export type RuntimeEnvironment = "preview" | "production" | "development";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export function getPrismaRuntimeEnvironment(): RuntimeEnvironment {
  const vercelEnv = process.env.VERCEL_ENV;
  if (vercelEnv === "preview") {
    return "preview";
  }
  if (vercelEnv === "production") {
    return "production";
  }
  if (vercelEnv === "development" || process.env.NODE_ENV === "development") {
    return "development";
  }
  return "production";
}

export function getValidatedDatabaseUrl(): string {
  const runtimeEnv = getPrismaRuntimeEnvironment();

  let connectionString: string | undefined;
  let expectedHost: string | undefined;

  if (runtimeEnv === "preview") {
    // Vercel Preview must connect strictly to an isolated development/preview database
    // and never silently inherit or fall back to production.
    if (process.env.DEV_DATABASE_URL) {
      connectionString = process.env.DEV_DATABASE_URL;
      expectedHost =
        process.env.DEV_EXPECTED_DATABASE_HOST ||
        process.env.EXPECTED_DATABASE_HOST;
    } else {
      connectionString = process.env.DATABASE_URL;
      expectedHost =
        process.env.DEV_EXPECTED_DATABASE_HOST ||
        process.env.EXPECTED_DATABASE_HOST;
    }

    if (!connectionString) {
      throw new Error(
        "DEV_DATABASE_URL or Preview-scoped DATABASE_URL is not set for Vercel Preview"
      );
    }
    if (!expectedHost) {
      throw new Error(
        "DEV_EXPECTED_DATABASE_HOST or Preview-scoped EXPECTED_DATABASE_HOST is not set for Vercel Preview"
      );
    }
  } else {
    connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set");
    }

    expectedHost = process.env.EXPECTED_DATABASE_HOST;
    if (!expectedHost) {
      throw new Error("EXPECTED_DATABASE_HOST is not set");
    }
  }

  let actualHost: string;
  try {
    actualHost = new URL(connectionString).hostname;
  } catch {
    throw new Error("DATABASE_URL is not a valid URL format");
  }

  const normalizedActualHost = actualHost.replace("-pooler", "");
  const normalizedExpectedHost = expectedHost.trim().replace("-pooler", "");

  if (runtimeEnv === "preview") {
    const blockedProdHost = (
      process.env.PROD_EXPECTED_DATABASE_HOST ||
      process.env.PRODUCTION_DATABASE_HOST ||
      ""
    )
      .trim()
      .replace("-pooler", "");

    if (blockedProdHost && normalizedActualHost === blockedProdHost) {
      throw new Error(
        `Database branch isolation failed: Vercel Preview attempted to connect to production branch '${normalizedActualHost}'.`
      );
    }
  }

  if (normalizedActualHost !== normalizedExpectedHost) {
    throw new Error(
      `Database branch validation failed: connected to '${normalizedActualHost}', but expected '${normalizedExpectedHost}'.`
    );
  }

  return connectionString;
}

function createPrismaClient() {
  const connectionString = getValidatedDatabaseUrl();
  const adapter = new PrismaNeon({
    connectionString,
    max: 25,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 25000,
  });
  return new PrismaClient({ adapter });
}

function getPrismaClient(): PrismaClient {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createPrismaClient();
  }
  return globalForPrisma.prisma;
}

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrismaClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
