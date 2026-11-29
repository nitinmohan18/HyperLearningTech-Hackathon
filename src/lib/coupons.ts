import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { prisma } from "./prisma";
import { EVENT_DETAILS } from "./constants";
import { CouponCodeSchema, ReferralCodeSchema } from "./validations";
import { isSelfReferralParticipant } from "./ambassadors";

export interface PaymentQrResolution {
  available: boolean;
  qrPath: string | null;
  expectedAsset: string;
  rupees: number;
}

export function formatPaise(paise: number): string {
  const rupees = Math.round(paise) / 100;
  return Number.isInteger(rupees) ? `₹${rupees}` : `₹${rupees.toFixed(2)}`;
}

/**
 * Resolve an existing QR image under public/images/ for a payable amount in paise.
 * Never generates missing QR images — reports availability so inconsistent states are blocked.
 */
export function resolvePaymentQrAsset(payablePaise: number): PaymentQrResolution {
  if (!Number.isInteger(payablePaise) || payablePaise <= 0 || payablePaise % 100 !== 0) {
    const rupees = Math.max(0, Math.round(payablePaise / 100));
    return {
      available: false,
      qrPath: null,
      expectedAsset: `public/images/payment-qr-${rupees}.png`,
      rupees,
    };
  }

  const rupees = payablePaise / 100;
  const filename = `payment-qr-${rupees}.png`;
  const diskPath = resolve(process.cwd(), "public", "images", filename);
  const available = existsSync(diskPath);

  return {
    available,
    qrPath: available ? `/images/${filename}` : null,
    expectedAsset: `public/images/${filename}`,
    rupees,
  };
}

export function calculateCouponDiscountPaise(
  coupon: {
    discountType: "FIXED_PAISE" | "PERCENTAGE";
    discountValue: number;
    maxDiscountPaise: number | null;
  },
  originalFeePaise: number
): { discountPaise: number; finalPayablePaise: number } {
  let rawDiscount = 0;

  if (coupon.discountType === "FIXED_PAISE") {
    rawDiscount = coupon.discountValue;
  } else {
    rawDiscount = Math.floor((originalFeePaise * coupon.discountValue) / 100);
    if (coupon.maxDiscountPaise !== null && coupon.maxDiscountPaise >= 0) {
      rawDiscount = Math.min(rawDiscount, coupon.maxDiscountPaise);
    }
  }

  const discountPaise = Math.max(0, Math.min(rawDiscount, originalFeePaise));
  const finalPayablePaise = originalFeePaise - discountPaise;

  return { discountPaise, finalPayablePaise };
}

export function calculateReferralDiscountPaise(originalFeePaise: number): {
  discountPaise: number;
  finalPayablePaise: number;
} {
  const discountPaise = Math.max(
    0,
    Math.min(
      Math.floor((originalFeePaise * EVENT_DETAILS.referralDiscountPercent) / 100),
      originalFeePaise
    )
  );
  return {
    discountPaise,
    finalPayablePaise: originalFeePaise - discountPaise,
  };
}

const REFERRAL_REQUIRED_COUPON_CODES = new Set<string>(["HLT-10"]);

export function couponRequiresActiveReferral(code: string): boolean {
  return REFERRAL_REQUIRED_COUPON_CODES.has(code.trim().toUpperCase());
}

export interface ValidatedCouponResult {
  valid: true;
  coupon: {
    id: string;
    code: string;
    discountType: "FIXED_PAISE" | "PERCENTAGE";
    discountValue: number;
    maxDiscountPaise: number | null;
    maxUses: number | null;
    usedCount: number;
    description: string | null;
  };
  requiresActiveReferral: boolean;
  originalFeePaise: number;
  discountPaise: number;
  finalPayablePaise: number;
  originalFeeFormatted: string;
  discountFormatted: string;
  finalPayableFormatted: string;
  qrPath: string;
}

export interface InvalidCouponResult {
  valid: false;
  status: number;
  error: string;
  missingQrAsset?: string;
}

export async function validateCouponForRegistration(
  rawCode: string,
  originalFeePaise: number = EVENT_DETAILS.squadFeePaise,
  rawReferralCode?: string | null
): Promise<ValidatedCouponResult | InvalidCouponResult> {
  const parsed = CouponCodeSchema.safeParse(rawCode);
  if (!parsed.success) {
    return {
      valid: false,
      status: 400,
      error: parsed.error.issues[0]?.message || "Invalid coupon code format.",
    };
  }

  const code = parsed.data;
  const coupon = await prisma.coupon.findUnique({ where: { code } });

  if (!coupon) {
    return { valid: false, status: 404, error: "Invalid coupon code." };
  }

  if (!coupon.isActive) {
    return { valid: false, status: 400, error: "This coupon code is inactive." };
  }

  if (coupon.expiresAt && coupon.expiresAt <= new Date()) {
    return { valid: false, status: 400, error: "This coupon code has expired." };
  }

  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    return {
      valid: false,
      status: 400,
      error: "This coupon code has reached its usage limit.",
    };
  }

  if (coupon.minFeePaise !== null && originalFeePaise < coupon.minFeePaise) {
    return {
      valid: false,
      status: 400,
      error: `This coupon requires a minimum fee of ${formatPaise(coupon.minFeePaise)}.`,
    };
  }

  const requiresActiveReferral = couponRequiresActiveReferral(coupon.code);
  if (requiresActiveReferral) {
    if (!rawReferralCode || !rawReferralCode.trim()) {
      return {
        valid: false,
        status: 400,
        error: `Coupon ${coupon.code} requires an active Campus Ambassador referral code.`,
      };
    }

    const referralCheck = await validateAmbassadorReferralCode(
      rawReferralCode,
      originalFeePaise
    );
    if (!referralCheck.valid) {
      return {
        valid: false,
        status: 400,
        error: `Coupon ${coupon.code} requires an active Campus Ambassador referral code.`,
      };
    }
  }

  const { discountPaise, finalPayablePaise } = calculateCouponDiscountPaise(
    coupon,
    originalFeePaise
  );

  if (discountPaise <= 0 || finalPayablePaise <= 0) {
    return {
      valid: false,
      status: 422,
      error: "This coupon produces an invalid payable amount for manual UPI verification.",
    };
  }

  const qr = resolvePaymentQrAsset(finalPayablePaise);
  if (!qr.available || !qr.qrPath) {
    return {
      valid: false,
      status: 422,
      missingQrAsset: qr.expectedAsset,
      error: `Discounted payment QR (${qr.expectedAsset}) for ${formatPaise(
        finalPayablePaise
      )} is unavailable. Please remove this coupon or contact the organisers.`,
    };
  }

  return {
    valid: true,
    coupon: {
      id: coupon.id,
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      maxDiscountPaise: coupon.maxDiscountPaise,
      maxUses: coupon.maxUses,
      usedCount: coupon.usedCount,
      description: coupon.description,
    },
    requiresActiveReferral,
    originalFeePaise,
    discountPaise,
    finalPayablePaise,
    originalFeeFormatted: formatPaise(originalFeePaise),
    discountFormatted: formatPaise(discountPaise),
    finalPayableFormatted: formatPaise(finalPayablePaise),
    qrPath: qr.qrPath,
  };
}

export async function validateAmbassadorReferralCode(
  rawCode: string,
  originalFeePaise: number = EVENT_DETAILS.squadFeePaise
): Promise<
  | {
      valid: true;
      ambassador: {
        id: string;
        referralCode: string;
        fullName: string;
        email: string;
        normalizedWhatsapp: string | null;
        commissionPaise: number;
      };
      originalFeePaise: number;
      discountPaise: number;
      finalPayablePaise: number;
      originalFeeFormatted: string;
      discountFormatted: string;
      finalPayableFormatted: string;
      qrPath: string;
    }
  | { valid: false; status: number; error: string; missingQrAsset?: string }
> {
  const parsed = ReferralCodeSchema.safeParse(rawCode);
  if (!parsed.success) {
    return {
      valid: false,
      status: 400,
      error: parsed.error.issues[0]?.message || "Invalid referral code format.",
    };
  }

  const referralCode = parsed.data;
  const ambassador = await prisma.ambassador.findUnique({
    where: { referralCode },
    select: {
      id: true,
      referralCode: true,
      fullName: true,
      email: true,
      normalizedWhatsapp: true,
      isActive: true,
      commissionPaise: true,
    },
  });

  if (!ambassador || !ambassador.isActive) {
    return {
      valid: false,
      status: 404,
      error: "Invalid or inactive Campus Ambassador referral code.",
    };
  }

  const { discountPaise, finalPayablePaise } =
    calculateReferralDiscountPaise(originalFeePaise);
  const qr = resolvePaymentQrAsset(finalPayablePaise);
  if (!qr.available || !qr.qrPath) {
    return {
      valid: false,
      status: 422,
      missingQrAsset: qr.expectedAsset,
      error: `Discounted payment QR (${qr.expectedAsset}) for ${formatPaise(
        finalPayablePaise
      )} is unavailable. Please remove the referral code or contact the organisers.`,
    };
  }

  return {
    valid: true,
    ambassador: {
      id: ambassador.id,
      referralCode: ambassador.referralCode,
      fullName: ambassador.fullName,
      email: ambassador.email,
      normalizedWhatsapp: ambassador.normalizedWhatsapp,
      commissionPaise: ambassador.commissionPaise,
    },
    originalFeePaise,
    discountPaise,
    finalPayablePaise,
    originalFeeFormatted: formatPaise(originalFeePaise),
    discountFormatted: formatPaise(discountPaise),
    finalPayableFormatted: formatPaise(finalPayablePaise),
    qrPath: qr.qrPath,
  };
}

export async function resolveRegistrationPricing(params: {
  originalFeePaise: number;
  rawCouponCode?: string | null;
  rawReferralCode?: string | null;
  participantEmails?: string[];
  participantPhones?: string[];
}): Promise<
  | {
      ok: true;
      originalFeePaise: number;
      discountPaise: number;
      finalPayablePaise: number;
      discountSource: "NONE" | "REFERRAL" | "COUPON";
      coupon: {
        id: string;
        code: string;
        maxUses: number | null;
      } | null;
      ambassador: {
        id: string;
        referralCode: string;
        fullName: string;
        commissionPaise: number;
      } | null;
      qrPath: string;
    }
  | {
      ok: false;
      field: "couponCode" | "referralCode";
      status: number;
      error: string;
      missingQrAsset?: string;
    }
> {
  const {
    originalFeePaise,
    rawCouponCode,
    rawReferralCode,
    participantEmails = [],
    participantPhones = [],
  } = params;

  const hasReferral = Boolean(rawReferralCode && rawReferralCode.trim());
  const hasCoupon = Boolean(rawCouponCode && rawCouponCode.trim());

  const [referralCheck, couponCheck] = await Promise.all([
    hasReferral
      ? validateAmbassadorReferralCode(rawReferralCode!, originalFeePaise)
      : Promise.resolve(null),
    hasCoupon
      ? validateCouponForRegistration(rawCouponCode!, originalFeePaise, rawReferralCode)
      : Promise.resolve(null),
  ]);

  if (referralCheck && !referralCheck.valid) {
    return {
      ok: false,
      field: "referralCode",
      status: referralCheck.status,
      error: referralCheck.error,
      missingQrAsset: referralCheck.missingQrAsset,
    };
  }

  if (
    referralCheck?.valid &&
    (participantEmails.length > 0 || participantPhones.length > 0) &&
    isSelfReferralParticipant(
      referralCheck.ambassador,
      participantEmails,
      participantPhones
    )
  ) {
    return {
      ok: false,
      field: "referralCode",
      status: 400,
      error:
        "Self-referral is not permitted. You cannot apply your own Campus Ambassador referral code to your registration.",
    };
  }

  if (couponCheck && !couponCheck.valid) {
    return {
      ok: false,
      field: "couponCode",
      status: couponCheck.status,
      error: couponCheck.error,
      missingQrAsset: couponCheck.missingQrAsset,
    };
  }

  const ambassador = referralCheck?.valid
    ? {
        id: referralCheck.ambassador.id,
        referralCode: referralCheck.ambassador.referralCode,
        fullName: referralCheck.ambassador.fullName,
        commissionPaise: referralCheck.ambassador.commissionPaise,
      }
    : null;
  const coupon = couponCheck?.valid
    ? {
        id: couponCheck.coupon.id,
        code: couponCheck.coupon.code,
        maxUses: couponCheck.coupon.maxUses,
      }
    : null;
  const couponDiscountPaise = couponCheck?.valid ? couponCheck.discountPaise : 0;

  // Discounts never stack: valid coupon takes priority over referral discount;
  // referral attribution is always preserved on the registration.
  let discountSource: "NONE" | "REFERRAL" | "COUPON" = "NONE";
  let discountPaise = 0;

  if (coupon) {
    discountSource = "COUPON";
    discountPaise = couponDiscountPaise;
  } else if (ambassador) {
    discountSource = "REFERRAL";
    discountPaise = calculateReferralDiscountPaise(originalFeePaise).discountPaise;
  }

  const finalPayablePaise = originalFeePaise - discountPaise;
  const qr = resolvePaymentQrAsset(finalPayablePaise);
  if (!qr.available || !qr.qrPath) {
    return {
      ok: false,
      field: discountSource === "COUPON" ? "couponCode" : "referralCode",
      status: 422,
      missingQrAsset: qr.expectedAsset,
      error: `Payment QR (${qr.expectedAsset}) for ${formatPaise(
        finalPayablePaise
      )} is unavailable.`,
    };
  }

  return {
    ok: true,
    originalFeePaise,
    discountPaise,
    finalPayablePaise,
    discountSource,
    coupon,
    ambassador,
    qrPath: qr.qrPath,
  };
}
