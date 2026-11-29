export interface TurnstileVerificationResult {
  valid: boolean;
  skipped: boolean;
  error?: string;
}

/**
 * Verifies a Cloudflare Turnstile token server-side when TURNSTILE_SECRET_KEY is configured.
 * If TURNSTILE_SECRET_KEY is unset, verification is skipped cleanly so local/staging setups continue to work.
 */
export async function verifyTurnstileToken(
  token: string | null | undefined,
  remoteIp?: string
): Promise<TurnstileVerificationResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    return { valid: true, skipped: true };
  }

  const cleanToken = typeof token === "string" ? token.trim() : "";
  if (!cleanToken || cleanToken.length > 2048) {
    return {
      valid: false,
      skipped: false,
      error: "Security verification is required before submitting.",
    };
  }

  try {
    const body = new URLSearchParams({
      secret,
      response: cleanToken,
      ...(remoteIp ? { remoteip: remoteIp } : {}),
    });

    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });

    if (!res.ok) {
      return {
        valid: false,
        skipped: false,
        error: "Unable to verify security check. Please retry.",
      };
    }

    const data = (await res.json().catch(() => null)) as { success?: boolean } | null;
    if (data?.success === true) {
      return { valid: true, skipped: false };
    }

    return {
      valid: false,
      skipped: false,
      error: "Security check failed or expired. Please try again.",
    };
  } catch {
    return {
      valid: false,
      skipped: false,
      error: "Security verification timed out. Please retry.",
    };
  }
}
