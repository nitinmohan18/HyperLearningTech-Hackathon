import { cleanGithubUsername, GithubUsernameSchema } from "./validations";

export interface GithubUserSuggestion {
  login: string;
  avatarUrl: string;
  name: string | null;
  htmlUrl: string;
}

export interface GithubSearchResult {
  users: GithubUserSuggestion[];
  degraded: boolean;
  rateLimited: boolean;
  message?: string;
}

export interface GithubVerifyResult {
  exists: boolean | null; // null = GitHub temporarily unavailable / rate-limited
  user: GithubUserSuggestion | null;
  degraded: boolean;
  rateLimited: boolean;
  message?: string;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const VERIFY_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_CACHE_ENTRIES = 500;
const MAX_RATE_LIMIT_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes

const globalForGithub = globalThis as unknown as {
  ghSearchCache?: Map<string, CacheEntry<GithubSearchResult>>;
  ghVerifyCache?: Map<string, CacheEntry<GithubVerifyResult>>;
  ghInFlightSearch?: Map<string, Promise<GithubSearchResult>>;
  ghInFlightVerify?: Map<string, Promise<GithubVerifyResult>>;
  ghRateLimitUntil?: number;
};

const searchCache =
  globalForGithub.ghSearchCache ??
  (globalForGithub.ghSearchCache = new Map<string, CacheEntry<GithubSearchResult>>());
const verifyCache =
  globalForGithub.ghVerifyCache ??
  (globalForGithub.ghVerifyCache = new Map<string, CacheEntry<GithubVerifyResult>>());
const inFlightSearch =
  globalForGithub.ghInFlightSearch ??
  (globalForGithub.ghInFlightSearch = new Map<string, Promise<GithubSearchResult>>());
const inFlightVerify =
  globalForGithub.ghInFlightVerify ??
  (globalForGithub.ghInFlightVerify = new Map<string, Promise<GithubVerifyResult>>());

function recordRateLimitCooldown(headers?: Headers): void {
  let cooldownMs = 60_000; // safe 60s default cooldown on 403/429
  if (headers) {
    const retryAfter = headers.get("retry-after");
    const resetHeader = headers.get("x-ratelimit-reset");
    const remaining = headers.get("x-ratelimit-remaining");

    if (retryAfter) {
      const secs = Number(retryAfter);
      if (Number.isFinite(secs) && secs > 0) {
        cooldownMs = Math.min(secs * 1000, MAX_RATE_LIMIT_COOLDOWN_MS);
      }
    } else if (resetHeader && (remaining === "0" || remaining === null)) {
      const resetEpochMs = Number(resetHeader) * 1000;
      const delta = resetEpochMs - Date.now();
      if (Number.isFinite(delta) && delta > 0) {
        cooldownMs = Math.min(delta, MAX_RATE_LIMIT_COOLDOWN_MS);
      }
    }
  }
  globalForGithub.ghRateLimitUntil = Math.max(
    globalForGithub.ghRateLimitUntil ?? 0,
    Date.now() + cooldownMs
  );
}

function isInRateLimitCooldown(): boolean {
  const until = globalForGithub.ghRateLimitUntil ?? 0;
  return Date.now() < until;
}

function getCached<T>(cache: Map<string, CacheEntry<T>>, key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached<T>(cache: Map<string, CacheEntry<T>>, key: string, value: T, ttlMs: number): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function buildGithubHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "HyperLearningTech-Winter-Hackathon-2026",
  };
  const token = process.env.GITHUB_API_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

/**
 * Search GitHub users matching a login prefix/substring (>= 3 chars) and prioritize exact matches.
 */
export async function searchGithubUsers(
  rawQuery: string,
  signal?: AbortSignal
): Promise<GithubSearchResult> {
  const query = cleanGithubUsername(rawQuery);
  if (query.length < 3 || query.length > 39 || !/^[a-zA-Z0-9-]+$/.test(query)) {
    return { users: [], degraded: false, rateLimited: false };
  }

  const cacheKey = query.toLowerCase();
  const cached = getCached(searchCache, cacheKey);
  if (cached) return cached;

  if (isInRateLimitCooldown()) {
    return {
      users: [],
      degraded: true,
      rateLimited: true,
      message: "GitHub search rate limit reached. You can still type your exact username.",
    };
  }

  const existingInFlight = inFlightSearch.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const fetchPromise = (async (): Promise<GithubSearchResult> => {
    const timeoutSignal = AbortSignal.timeout(4000);
    const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

    try {
      const url = `https://api.github.com/search/users?q=${encodeURIComponent(query)}+in:login+type:user&per_page=8`;
      const res = await fetch(url, {
        method: "GET",
        headers: buildGithubHeaders(),
        signal: combinedSignal,
        cache: "no-store",
      });

      if (res.headers.get("x-ratelimit-remaining") === "0") {
        recordRateLimitCooldown(res.headers);
      }

      if (res.status === 403 || res.status === 429) {
        recordRateLimitCooldown(res.headers);
        return {
          users: [],
          degraded: true,
          rateLimited: true,
          message: "GitHub search rate limit reached. You can still type your exact username.",
        };
      }

      if (!res.ok) {
        return {
          users: [],
          degraded: true,
          rateLimited: false,
          message: "GitHub suggestions are temporarily unavailable. You can still enter your username manually.",
        };
      }

      const json = await res.json();
      const rawItems: Array<Record<string, unknown>> = Array.isArray(json?.items) ? json.items : [];

      const mapped: GithubUserSuggestion[] = rawItems
        .filter((item) => typeof item?.login === "string" && typeof item?.avatar_url === "string")
        .map((item) => ({
          login: String(item.login),
          avatarUrl: String(item.avatar_url),
          name: typeof item.name === "string" && item.name.trim() ? item.name.trim() : null,
          htmlUrl: typeof item.html_url === "string" ? item.html_url : `https://github.com/${String(item.login)}`,
        }));

      // Prioritize exact login match, then prefix matches, preserving GitHub ranking otherwise
      const lowerQ = query.toLowerCase();
      mapped.sort((a, b) => {
        const aLower = a.login.toLowerCase();
        const bLower = b.login.toLowerCase();
        const aExact = aLower === lowerQ ? 0 : aLower.startsWith(lowerQ) ? 1 : 2;
        const bExact = bLower === lowerQ ? 0 : bLower.startsWith(lowerQ) ? 1 : 2;
        return aExact - bExact;
      });

      const result: GithubSearchResult = {
        users: mapped.slice(0, 8),
        degraded: false,
        rateLimited: false,
      };

      setCached(searchCache, cacheKey, result, SEARCH_CACHE_TTL_MS);
      return result;
    } catch {
      return {
        users: [],
        degraded: true,
        rateLimited: false,
        message: "GitHub suggestions are temporarily unavailable. You can still enter your username manually.",
      };
    } finally {
      inFlightSearch.delete(cacheKey);
    }
  })();

  inFlightSearch.set(cacheKey, fetchPromise);
  return fetchPromise;
}

/**
 * Verify exact GitHub account existence via GET /users/{username}.
 * Fails open (exists: null, degraded: true) when GitHub is rate-limited or unreachable
 * so valid accounts are never falsely rejected.
 */
export async function verifyGithubUserExists(
  rawUsername: string,
  signal?: AbortSignal,
  timeoutMs = 3500
): Promise<GithubVerifyResult> {
  const parsed = GithubUsernameSchema.safeParse(rawUsername);
  if (!parsed.success) {
    return {
      exists: false,
      user: null,
      degraded: false,
      rateLimited: false,
      message: parsed.error.issues[0]?.message || "Invalid GitHub username format",
    };
  }

  const username = parsed.data;
  const cacheKey = username.toLowerCase();
  const cached = getCached(verifyCache, cacheKey);
  if (cached) return cached;

  if (isInRateLimitCooldown()) {
    return {
      exists: null,
      user: null,
      degraded: true,
      rateLimited: true,
      message: "GitHub verification rate limit reached. Account existence will be checked later.",
    };
  }

  const existingInFlight = inFlightVerify.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const fetchPromise = (async (): Promise<GithubVerifyResult> => {
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

    try {
      const url = `https://api.github.com/users/${encodeURIComponent(username)}`;
      const res = await fetch(url, {
        method: "GET",
        headers: buildGithubHeaders(),
        signal: combinedSignal,
        cache: "no-store",
      });

      if (res.headers.get("x-ratelimit-remaining") === "0") {
        recordRateLimitCooldown(res.headers);
      }

      if (res.status === 404) {
        const notFound: GithubVerifyResult = {
          exists: false,
          user: null,
          degraded: false,
          rateLimited: false,
          message: `GitHub account '@${username}' was not found. Please check the spelling.`,
        };
        setCached(verifyCache, cacheKey, notFound, VERIFY_CACHE_TTL_MS);
        return notFound;
      }

      if (res.status === 403 || res.status === 429) {
        recordRateLimitCooldown(res.headers);
        return {
          exists: null,
          user: null,
          degraded: true,
          rateLimited: true,
          message: "GitHub verification rate limit reached. Account existence will be checked later.",
        };
      }

      if (!res.ok) {
        return {
          exists: null,
          user: null,
          degraded: true,
          rateLimited: false,
          message: "GitHub verification temporarily unavailable.",
        };
      }

      const data = await res.json();
      const user: GithubUserSuggestion = {
        login: typeof data?.login === "string" ? data.login : username,
        avatarUrl: typeof data?.avatar_url === "string" ? data.avatar_url : "",
        name: typeof data?.name === "string" && data.name.trim() ? data.name.trim() : null,
        htmlUrl: typeof data?.html_url === "string" ? data.html_url : `https://github.com/${username}`,
      };

      const verified: GithubVerifyResult = {
        exists: true,
        user,
        degraded: false,
        rateLimited: false,
      };
      setCached(verifyCache, cacheKey, verified, VERIFY_CACHE_TTL_MS);
      return verified;
    } catch {
      return {
        exists: null,
        user: null,
        degraded: true,
        rateLimited: false,
        message: "GitHub verification temporarily unavailable.",
      };
    } finally {
      inFlightVerify.delete(cacheKey);
    }
  })();

  inFlightVerify.set(cacheKey, fetchPromise);
  return fetchPromise;
}
