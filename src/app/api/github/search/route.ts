import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { RATE_LIMITS } from "@/lib/constants";
import { searchGithubUsers, verifyGithubUserExists } from "@/lib/github";
import { cleanGithubUsername, GithubUsernameSchema } from "@/lib/validations";

export const dynamic = "force-dynamic";

const SearchQuerySchema = z
  .string()
  .trim()
  .transform((v) => cleanGithubUsername(v))
  .pipe(
    z
      .string()
      .min(3, "Enter at least 3 characters to search GitHub")
      .max(39, "GitHub query must be at most 39 characters")
      .regex(/^[a-zA-Z0-9-]+$/, "GitHub usernames can only contain letters, numbers, and hyphens")
  );

export async function GET(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const rate = await checkRateLimit(
      `github_search:${ip}`,
      RATE_LIMITS.GITHUB_SEARCH.points,
      RATE_LIMITS.GITHUB_SEARCH.windowSeconds
    );
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "Too many GitHub search requests. Please wait a moment.",
          degraded: true,
          rateLimited: true,
          users: [],
        },
        { status: 429 }
      );
    }

    const { searchParams } = new URL(req.url);
    const verifyParam = searchParams.get("verify");
    const queryParam = searchParams.get("q");

    if (verifyParam !== null) {
      const parsedUser = GithubUsernameSchema.safeParse(verifyParam);
      if (!parsedUser.success) {
        return NextResponse.json(
          {
            exists: false,
            user: null,
            degraded: false,
            rateLimited: false,
            error: parsedUser.error.issues[0]?.message || "Invalid GitHub username format",
          },
          { status: 400 }
        );
      }

      const result = await verifyGithubUserExists(parsedUser.data, req.signal);
      return NextResponse.json(result, {
        headers: {
          "Cache-Control": result.degraded
            ? "no-store"
            : "public, max-age=300, s-maxage=600, stale-while-revalidate=60",
        },
      });
    }

    if (queryParam !== null) {
      const parsedQuery = SearchQuerySchema.safeParse(queryParam);
      if (!parsedQuery.success) {
        return NextResponse.json(
          {
            users: [],
            degraded: false,
            rateLimited: false,
            error: parsedQuery.error.issues[0]?.message || "Invalid GitHub search query",
          },
          { status: 400 }
        );
      }

      const result = await searchGithubUsers(parsedQuery.data, req.signal);
      return NextResponse.json(result, {
        headers: {
          "Cache-Control": result.degraded
            ? "no-store"
            : "public, max-age=180, s-maxage=300, stale-while-revalidate=60",
        },
      });
    }

    return NextResponse.json(
      { error: "Provide either 'q' or 'verify' query parameter" },
      { status: 400 }
    );
  } catch (err) {
    console.error(
      "GET /api/github/search error:",
      err instanceof Error ? err.message : "unknown"
    );
    return NextResponse.json(
      {
        users: [],
        exists: null,
        degraded: true,
        rateLimited: false,
        message: "GitHub lookup temporarily unavailable",
      },
      { status: 200 }
    );
  }
}
