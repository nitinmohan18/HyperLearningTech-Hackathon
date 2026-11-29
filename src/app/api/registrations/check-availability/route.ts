import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { RATE_LIMITS } from "@/lib/constants";
import { RegistrationAvailabilitySchema } from "@/lib/validations";
import {
  checkRegistrationIdentifiersAvailability,
  verifySameOriginRequest,
} from "@/lib/registration-checks";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const originCheck = verifySameOriginRequest(req);
    if (!originCheck.allowed) {
      return NextResponse.json(
        { error: originCheck.reason || "Forbidden" },
        { status: 403 }
      );
    }

    const ip = getClientIp(req.headers);
    const [minuteRate, burstWindowRate] = await Promise.all([
      checkRateLimit(
        `avail_min:${ip}`,
        RATE_LIMITS.AVAILABILITY_CHECK.points,
        RATE_LIMITS.AVAILABILITY_CHECK.windowSeconds
      ),
      checkRateLimit(
        `avail_15m:${ip}`,
        RATE_LIMITS.AVAILABILITY_WINDOW_15M.points,
        RATE_LIMITS.AVAILABILITY_WINDOW_15M.windowSeconds
      ),
    ]);

    if (!minuteRate.allowed || !burstWindowRate.allowed) {
      return NextResponse.json(
        { error: "Too many validation requests. Please wait a moment and try again." },
        { status: 429, headers: { "Cache-Control": "no-store" } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const parsed = RegistrationAvailabilitySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Invalid availability check payload.",
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const result = await checkRegistrationIdentifiersAvailability(parsed.data);

    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error(
      "POST /api/registrations/check-availability error:",
      err instanceof Error ? err.message : "unknown"
    );
    return NextResponse.json(
      { error: "Unable to verify registration availability right now." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
