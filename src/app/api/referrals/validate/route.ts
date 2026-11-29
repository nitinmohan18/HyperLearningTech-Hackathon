import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { RATE_LIMITS } from "@/lib/constants";
import { validateAmbassadorReferralCode } from "@/lib/coupons";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const rate = await checkRateLimit(
      `referral_validate:${ip}`,
      RATE_LIMITS.REFERRAL_VALIDATE.points,
      RATE_LIMITS.REFERRAL_VALIDATE.windowSeconds
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many referral verification requests. Please wait a minute." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawCode = typeof body?.referralCode === "string" ? body.referralCode : "";

    const result = await validateAmbassadorReferralCode(rawCode);
    if (!result.valid) {
      return NextResponse.json(
        {
          valid: false,
          error: result.error,
          ...(result.missingQrAsset ? { missingQrAsset: result.missingQrAsset } : {}),
        },
        { status: result.status }
      );
    }

    return NextResponse.json({
      valid: true,
      referralCode: result.ambassador.referralCode,
      ambassadorName: result.ambassador.fullName.split(" ")[0] || "Ambassador",
      originalFeePaise: result.originalFeePaise,
      discountPaise: result.discountPaise,
      finalPayablePaise: result.finalPayablePaise,
      originalFeeFormatted: result.originalFeeFormatted,
      discountFormatted: result.discountFormatted,
      finalPayableFormatted: result.finalPayableFormatted,
      qrPath: result.qrPath,
    });
  } catch (err) {
    console.error(
      "POST /api/referrals/validate error:",
      err instanceof Error ? err.message : "unknown"
    );
    return NextResponse.json(
      { error: "Failed to verify referral code. Please try again." },
      { status: 500 }
    );
  }
}
