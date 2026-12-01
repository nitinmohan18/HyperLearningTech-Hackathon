import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { EVENT_DETAILS, RATE_LIMITS } from "@/lib/constants";
import { RegistrationPreflightSchema } from "@/lib/validations";
import {
  checkParticipantsAgainstDatabase,
  mapZodIssueToRegistrationField,
  normalizeParticipantsList,
  verifySameOriginRequest,
} from "@/lib/registration-checks";
import { verifyGithubUserExists } from "@/lib/github";
import { formatPaise, resolveRegistrationPricing } from "@/lib/coupons";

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
    const rate = await checkRateLimit(
      `preflight:${ip}`,
      RATE_LIMITS.PREFLIGHT_CHECK.points,
      RATE_LIMITS.PREFLIGHT_CHECK.windowSeconds
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many validation attempts. Please wait a moment and try again." },
        { status: 429, headers: { "Cache-Control": "no-store" } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const parsed = RegistrationPreflightSchema.safeParse(body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const primary = mapZodIssueToRegistrationField(issue?.path || []);
      const fieldErrors = parsed.error.issues.map((iss) => ({
        ...mapZodIssueToRegistrationField(iss.path),
        message: iss.message,
      }));
      return NextResponse.json(
        {
          valid: false,
          error: issue?.message || "Validation failed",
          field: primary.field,
          participantIndex: primary.participantIndex,
          fieldErrors,
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const data = parsed.data;
    const normalizedParticipants = normalizeParticipantsList(data.participants);

    // 1. Check global uniqueness across all participants
    const dupCheck = await checkParticipantsAgainstDatabase(normalizedParticipants);
    if (!dupCheck.ok) {
      return NextResponse.json(
        {
          valid: false,
          error: dupCheck.error,
          field: dupCheck.field,
          participantIndex: dupCheck.participantIndex,
          fieldErrors: dupCheck.fieldErrors,
        },
        { status: dupCheck.status, headers: { "Cache-Control": "no-store" } }
      );
    }

    // 2. Verify Team Leader GitHub existence (fails open if GitHub is unavailable)
    const leaderParticipant = normalizedParticipants[0];
    if (leaderParticipant?.githubUsername) {
      const leaderGithubCheck = await verifyGithubUserExists(
        leaderParticipant.githubUsername,
        undefined,
        2500
      );
      if (leaderGithubCheck.exists === false) {
        return NextResponse.json(
          {
            valid: false,
            error: `GitHub account '@${leaderParticipant.githubUsername}' was not found. Please select or enter an existing GitHub username.`,
            field: "githubUsername",
            participantIndex: 0,
          },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    // 3. Revalidate referral/coupon eligibility & server-authoritative pricing.
    // An invalid optional referral or coupon must NEVER lock the participant out of ₹100 checkout;
    // return the recalculated safe pricing alongside code warnings when optional codes fail.
    const baseOriginalFeePaise =
      data.type === "SOLO" ? EVENT_DETAILS.soloFeePaise : EVENT_DETAILS.squadFeePaise;
    const participantEmails = normalizedParticipants.map((p) => p.normalizedEmail);
    const participantPhones = normalizedParticipants.map((p) => p.normalizedPhone);

    const warnings: Partial<Record<"referralCode" | "couponCode", string>> = {};
    let candidateReferral = data.referralCode ?? null;
    let candidateCoupon = data.couponCode ?? null;

    let pricing = await resolveRegistrationPricing({
      originalFeePaise: baseOriginalFeePaise,
      rawCouponCode: candidateCoupon,
      rawReferralCode: candidateReferral,
      participantEmails,
      participantPhones,
    });

    if (!pricing.ok) {
      warnings[pricing.field] = pricing.error;
      if (pricing.field === "referralCode") {
        candidateReferral = null;
      } else {
        candidateCoupon = null;
      }

      pricing = await resolveRegistrationPricing({
        originalFeePaise: baseOriginalFeePaise,
        rawCouponCode: candidateCoupon,
        rawReferralCode: candidateReferral,
        participantEmails,
        participantPhones,
      });

      if (!pricing.ok) {
        warnings[pricing.field] = pricing.error;
        if (pricing.field === "referralCode") {
          candidateReferral = null;
        } else {
          candidateCoupon = null;
        }
        pricing = await resolveRegistrationPricing({
          originalFeePaise: baseOriginalFeePaise,
          rawCouponCode: null,
          rawReferralCode: null,
        });
      }
    }

    if (!pricing.ok) {
      return NextResponse.json(
        {
          valid: false,
          error: pricing.error,
          field: pricing.field,
          ...(pricing.missingQrAsset ? { missingQrAsset: pricing.missingQrAsset } : {}),
        },
        { status: pricing.status, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      {
        valid: true,
        warnings,
        pricing: {
          originalFeePaise: pricing.originalFeePaise,
          discountPaise: pricing.discountPaise,
          finalPayablePaise: pricing.finalPayablePaise,
          originalFeeFormatted: formatPaise(pricing.originalFeePaise),
          discountFormatted:
            pricing.discountPaise > 0 ? formatPaise(pricing.discountPaise) : null,
          finalPayableFormatted: formatPaise(pricing.finalPayablePaise),
          discountSource: pricing.discountSource,
          couponCode: pricing.coupon?.code ?? null,
          referralCode: pricing.ambassador?.referralCode ?? null,
          qrPath: pricing.qrPath,
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error(
      "POST /api/registrations/preflight error:",
      err instanceof Error ? err.message : "unknown"
    );
    return NextResponse.json(
      { valid: false, error: "Unable to complete pre-payment validation. Please try again." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
