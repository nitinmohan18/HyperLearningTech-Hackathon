import { randomBytes } from "node:crypto";
import { prisma } from "./prisma";
import { normalizeEmail, normalizePhone } from "./validations";
import { getOwnerEmail } from "./email-outbox";

const REFERRAL_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const REFERRAL_SUFFIX_LENGTH = 4;

export function getPublicAppUrl(): string {
  const raw = process.env.APP_URL || "https://hackathon.hyperlearningtech.in";
  return raw.trim().replace(/\/+$/, "");
}

export function buildAmbassadorRegistrationUrl(referralCode: string): string {
  return `${getPublicAppUrl()}/register?ref=${encodeURIComponent(referralCode.trim().toUpperCase())}`;
}

/**
 * Generates an HLTCA referral code (e.g. HLTCA7K9M) using cryptographically secure bytes.
 * Never produces pending HLTCA-APP-* application references.
 */
export function generateAmbassadorReferralCode(): string {
  const bytes = randomBytes(REFERRAL_SUFFIX_LENGTH);
  let suffix = "";
  for (let i = 0; i < REFERRAL_SUFFIX_LENGTH; i++) {
    suffix += REFERRAL_ALPHABET[bytes[i] % REFERRAL_ALPHABET.length];
  }
  return `HLTCA${suffix}`;
}

export function isSelfReferralParticipant(
  ambassador: { email: string; normalizedWhatsapp?: string | null },
  participantEmails: string[],
  participantPhones: string[]
): boolean {
  const normalizedAmbEmail = normalizeEmail(ambassador.email);
  if (participantEmails.some((e) => normalizeEmail(e) === normalizedAmbEmail)) {
    return true;
  }

  if (ambassador.normalizedWhatsapp) {
    const normalizedAmbPhone = normalizePhone(ambassador.normalizedWhatsapp);
    if (participantPhones.some((p) => normalizePhone(p) === normalizedAmbPhone)) {
      return true;
    }
  }

  return false;
}

export interface CreateAmbassadorInput {
  fullName: string;
  email: string;
  whatsapp: string;
  background: string;
  organization: string | null;
  idempotencyKey?: string | null;
}

export type CreateAmbassadorResult =
  | {
      ok: true;
      alreadyRegistered: boolean;
      outboxIds: string[];
      ambassador: {
        id: string;
        fullName: string;
        referralCode: string;
        registrationUrl: string;
      };
    }
  | {
      ok: false;
      status: number;
      field?: "email" | "whatsapp";
      error: string;
    };

export async function createActiveAmbassadorWithWelcomeEmail(
  input: CreateAmbassadorInput
): Promise<CreateAmbassadorResult> {
  const normalizedEmail = normalizeEmail(input.email);
  const normalizedWhatsapp = normalizePhone(input.whatsapp);
  const cleanFullName = input.fullName.trim();
  const cleanIdempotencyKey = input.idempotencyKey?.trim() || null;

  if (cleanIdempotencyKey) {
    const existingByKey = await prisma.ambassador.findUnique({
      where: { idempotencyKey: cleanIdempotencyKey },
      select: {
        id: true,
        fullName: true,
        referralCode: true,
        isActive: true,
      },
    });
    if (existingByKey) {
      if (!existingByKey.isActive) {
        return {
          ok: false,
          status: 403,
          error: "This Campus Ambassador profile has been deactivated by the organisers.",
        };
      }
      return {
        ok: true,
        alreadyRegistered: true,
        outboxIds: [],
        ambassador: {
          id: existingByKey.id,
          fullName: existingByKey.fullName,
          referralCode: existingByKey.referralCode,
          registrationUrl: buildAmbassadorRegistrationUrl(existingByKey.referralCode),
        },
      };
    }
  }

  const [existingByEmail, existingByPhone] = await Promise.all([
    prisma.ambassador.findFirst({
      where: { email: { equals: normalizedEmail, mode: "insensitive" } },
      select: { id: true, isActive: true },
    }),
    prisma.ambassador.findUnique({
      where: { normalizedWhatsapp },
      select: { id: true, isActive: true },
    }),
  ]);

  if (existingByEmail) {
    if (!existingByEmail.isActive) {
      return {
        ok: false,
        status: 403,
        field: "email",
        error:
          "This Campus Ambassador account has been deactivated by the organisers. Contact admin@hyperlearningtech.in if you believe this is an error.",
      };
    }
    return {
      ok: false,
      status: 409,
      field: "email",
      error:
        "An active Campus Ambassador account is already registered with this email address. Check your confirmation email for your referral link.",
    };
  }

  if (existingByPhone) {
    if (!existingByPhone.isActive) {
      return {
        ok: false,
        status: 403,
        field: "whatsapp",
        error:
          "This Campus Ambassador account has been deactivated by the organisers. Contact admin@hyperlearningtech.in if you believe this is an error.",
      };
    }
    return {
      ok: false,
      status: 409,
      field: "whatsapp",
      error:
        "An active Campus Ambassador account is already registered with this WhatsApp number. Check your confirmation email for your referral link.",
    };
  }

  const envCommission = Number(process.env.AMBASSADOR_COMMISSION_PAISE || 0);
  const commissionPaise =
    Number.isFinite(envCommission) && envCommission > 0 ? Math.floor(envCommission) : 0;

  for (let attempt = 0; attempt < 6; attempt++) {
    const candidateCode = generateAmbassadorReferralCode();

    try {
      const created = await prisma.$transaction(
        async (tx) => {
          const codeCollision = await tx.ambassador.findUnique({
            where: { referralCode: candidateCode },
            select: { id: true },
          });
          if (codeCollision) {
            const err: any = new Error("Referral code collision");
            err.code = "P2002";
            err.meta = { target: ["referralCode"] };
            throw err;
          }

          const ambassador = await tx.ambassador.create({
            data: {
              referralCode: candidateCode,
              fullName: cleanFullName,
              email: normalizedEmail,
              whatsapp: input.whatsapp.trim(),
              normalizedWhatsapp,
              background: input.background,
              organization: input.organization,
              idempotencyKey: cleanIdempotencyKey,
              isActive: true,
              commissionPaise,
            },
            select: {
              id: true,
              fullName: true,
              referralCode: true,
              email: true,
              whatsapp: true,
              organization: true,
              background: true,
              createdAt: true,
            },
          });

          const registrationUrl = buildAmbassadorRegistrationUrl(ambassador.referralCode);
          const activatedAt = ambassador.createdAt.toISOString();
          const adminUrl = `${getPublicAppUrl()}/admin/ambassadors`;

          const welcomeJob = await tx.emailOutbox.create({
            data: {
              registrationId: null,
              recipient: ambassador.email,
              emailType: "AMBASSADOR_WELCOME",
              payload: {
                ambassadorName: ambassador.fullName,
                referralCode: ambassador.referralCode,
                registrationUrl,
              },
              status: "PENDING",
            },
            select: { id: true },
          });

          const adminNoticeJob = await tx.emailOutbox.create({
            data: {
              registrationId: null,
              recipient: getOwnerEmail(),
              emailType: "AMBASSADOR_NOTICE",
              payload: {
                ambassadorName: ambassador.fullName,
                email: ambassador.email,
                whatsapp: ambassador.whatsapp,
                organization: ambassador.organization,
                background: ambassador.background,
                referralCode: ambassador.referralCode,
                registrationUrl,
                activatedAt,
                adminUrl,
              },
              status: "PENDING",
            },
            select: { id: true },
          });

          return {
            ambassador,
            registrationUrl,
            outboxIds: [welcomeJob.id, adminNoticeJob.id],
          };
        },
        { maxWait: 10000, timeout: 20000 }
      );

      return {
        ok: true,
        alreadyRegistered: false,
        outboxIds: created.outboxIds,
        ambassador: {
          id: created.ambassador.id,
          fullName: created.ambassador.fullName,
          referralCode: created.ambassador.referralCode,
          registrationUrl: created.registrationUrl,
        },
      };
    } catch (err: any) {
      if (err?.code === "P2002") {
        const target = Array.isArray(err.meta?.target)
          ? err.meta.target.join(",")
          : String(err.meta?.target || "");
        if (target.includes("referralCode")) {
          continue;
        }
        if (target.includes("email")) {
          return {
            ok: false,
            status: 409,
            field: "email",
            error:
              "An active Campus Ambassador account is already registered with this email address. Check your confirmation email for your referral link.",
          };
        }
        if (target.includes("normalizedWhatsapp")) {
          return {
            ok: false,
            status: 409,
            field: "whatsapp",
            error:
              "An active Campus Ambassador account is already registered with this WhatsApp number. Check your confirmation email for your referral link.",
          };
        }
        if (target.includes("idempotencyKey") && cleanIdempotencyKey) {
          const raceExisting = await prisma.ambassador.findUnique({
            where: { idempotencyKey: cleanIdempotencyKey },
            select: { id: true, fullName: true, referralCode: true, isActive: true },
          });
          if (raceExisting && raceExisting.isActive) {
            return {
              ok: true,
              alreadyRegistered: true,
              outboxIds: [],
              ambassador: {
                id: raceExisting.id,
                fullName: raceExisting.fullName,
                referralCode: raceExisting.referralCode,
                registrationUrl: buildAmbassadorRegistrationUrl(raceExisting.referralCode),
              },
            };
          }
        }
      }
      throw err;
    }
  }

  throw new Error("Could not allocate a unique Campus Ambassador referral code.");
}
