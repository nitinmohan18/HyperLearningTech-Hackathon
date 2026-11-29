import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { RATE_LIMITS, EVENT_DETAILS } from "@/lib/constants";
import { validateCouponForRegistration } from "@/lib/coupons";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const rate = await checkRateLimit(
      `coupon_validate:${ip}`,
      RATE_LIMITS.COUPON_VALIDATE.points,
      RATE_LIMITS.COUPON_VALIDATE.windowSeconds
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many coupon attempts. Please wait a minute." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawCode = typeof body?.code === "string" ? body.code : "";
    const rawReferralCode =
      typeof body?.referralCode === "string" ? body.referralCode : null;

    const result = await validateCouponForRegistration(
      rawCode,
      EVENT_DETAILS.squadFeePaise,
      rawReferralCode
    );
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
      code: result.coupon.code,
      requiresActiveReferral: result.requiresActiveReferral,
      description: result.coupon.description,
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
      "POST /api/coupons/validate error:",
      err instanceof Error ? err.message : "unknown"
    );
    return NextResponse.json(
      { error: "Failed to validate coupon code. Please try again." },
      { status: 500 }
    );
  }
}
