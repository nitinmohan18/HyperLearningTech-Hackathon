import { prisma } from "./prisma";
import {
  EmailSchema,
  GithubUsernameSchema,
  PhoneSchema,
  TransactionReferenceSchema,
  cleanGithubUsername,
  normalizeEmail,
  normalizeGithub,
  normalizePhone,
} from "./validations";

export interface NormalizedParticipantPayload {
  fullName: string;
  email: string;
  phone: string;
  college: string;
  githubUsername: string | null;
  role: "LEADER" | "MEMBER";
  sortOrder: number;
  normalizedEmail: string;
  normalizedPhone: string;
  normalizedGithubUsername: string | null;
}

export interface DuplicateFieldError {
  field: "email" | "phone" | "githubUsername";
  participantIndex: number;
  message: string;
}

export type IdentifierAvailabilityStatus =
  | { available: true }
  | { available: false; reason: "taken" | "invalid"; message: string };

/**
 * Guard public registration check/preflight routes against cross-site abuse/enumeration.
 * Blocks cross-site requests and Origin/Host mismatches without exposing internal state.
 */
export function verifySameOriginRequest(req: Request): {
  allowed: boolean;
  reason?: string;
} {
  const secFetchSite = req.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return { allowed: false, reason: "Cross-site request blocked." };
  }

  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (origin && host) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (originHost !== host.trim().toLowerCase()) {
        return { allowed: false, reason: "Origin mismatch." };
      }
    } catch {
      return { allowed: false, reason: "Invalid request origin." };
    }
  }

  return { allowed: true };
}

export function mapZodIssueToRegistrationField(path: PropertyKey[]): {
  field: string;
  participantIndex?: number;
} {
  if (path[0] === "participants" && typeof path[1] === "number") {
    const participantIndex = path[1];
    const subField = String(path[2] || "participants");
    return { field: subField, participantIndex };
  }
  return { field: String(path[0] || "form") };
}

export function normalizeParticipantsList(
  participants: Array<{
    fullName: string;
    email: string;
    phone: string;
    college: string;
    githubUsername?: string | null;
  }>
): NormalizedParticipantPayload[] {
  return participants.map((p, idx) => {
    const cleanHandle =
      typeof p.githubUsername === "string" && p.githubUsername.trim().length > 0
        ? cleanGithubUsername(p.githubUsername)
        : null;
    return {
      fullName: p.fullName,
      email: p.email,
      phone: p.phone,
      college: p.college,
      githubUsername: cleanHandle,
      role: idx === 0 ? ("LEADER" as const) : ("MEMBER" as const),
      sortOrder: idx,
      normalizedEmail: normalizeEmail(p.email),
      normalizedPhone: normalizePhone(p.phone),
      normalizedGithubUsername: cleanHandle ? normalizeGithub(cleanHandle) : null,
    };
  });
}

/**
 * Lightweight privacy-preserving database check for individual identifiers.
 * Returns only generic availability booleans and never leaks stored PII.
 */
export async function checkRegistrationIdentifiersAvailability(input: {
  email?: string | null;
  phone?: string | null;
  githubUsername?: string | null;
  transactionReference?: string | null;
}): Promise<{
  checks: Partial<
    Record<
      "email" | "phone" | "githubUsername" | "transactionReference",
      IdentifierAvailabilityStatus
    >
  >;
}> {
  const checks: Partial<
    Record<
      "email" | "phone" | "githubUsername" | "transactionReference",
      IdentifierAvailabilityStatus
    >
  > = {};

  const tasks: Array<Promise<void>> = [];

  if (typeof input.email === "string" && input.email.trim().length > 0) {
    const parsedEmail = EmailSchema.safeParse(input.email);
    if (!parsedEmail.success) {
      checks.email = {
        available: false,
        reason: "invalid",
        message: parsedEmail.error.issues[0]?.message || "Enter a valid email address",
      };
    } else {
      const normalizedEmail = normalizeEmail(parsedEmail.data);
      tasks.push(
        prisma.participant
          .findUnique({
            where: { normalizedEmail },
            select: { id: true },
          })
          .then((existing) => {
            checks.email = existing
              ? {
                  available: false,
                  reason: "taken",
                  message: "This email address is already registered for this hackathon.",
                }
              : { available: true };
          })
      );
    }
  }

  if (typeof input.phone === "string" && input.phone.trim().length > 0) {
    const parsedPhone = PhoneSchema.safeParse(input.phone);
    if (!parsedPhone.success) {
      checks.phone = {
        available: false,
        reason: "invalid",
        message:
          parsedPhone.error.issues[0]?.message ||
          "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9",
      };
    } else {
      const normalizedPhone = normalizePhone(parsedPhone.data);
      tasks.push(
        prisma.participant
          .findUnique({
            where: { normalizedPhone },
            select: { id: true },
          })
          .then((existing) => {
            checks.phone = existing
              ? {
                  available: false,
                  reason: "taken",
                  message: "This mobile number is already registered for this hackathon.",
                }
              : { available: true };
          })
      );
    }
  }

  if (typeof input.githubUsername === "string" && input.githubUsername.trim().length > 0) {
    const parsedGithub = GithubUsernameSchema.safeParse(input.githubUsername);
    if (!parsedGithub.success) {
      checks.githubUsername = {
        available: false,
        reason: "invalid",
        message: parsedGithub.error.issues[0]?.message || "Invalid GitHub username",
      };
    } else {
      const normalizedGithubUsername = normalizeGithub(parsedGithub.data);
      tasks.push(
        prisma.participant
          .findUnique({
            where: { normalizedGithubUsername },
            select: { id: true },
          })
          .then((existing) => {
            checks.githubUsername = existing
              ? {
                  available: false,
                  reason: "taken",
                  message: "This GitHub username is already registered for this hackathon.",
                }
              : { available: true };
          })
      );
    }
  }

  if (
    typeof input.transactionReference === "string" &&
    input.transactionReference.trim().length > 0
  ) {
    const parsedUtr = TransactionReferenceSchema.safeParse(input.transactionReference);
    if (!parsedUtr.success) {
      checks.transactionReference = {
        available: false,
        reason: "invalid",
        message:
          parsedUtr.error.issues[0]?.message ||
          "Enter a valid UPI UTR / transaction reference",
      };
    } else {
      const normalizedUtr = parsedUtr.data.trim().toUpperCase();
      tasks.push(
        prisma.payment
          .findUnique({
            where: { activeTransactionReference: normalizedUtr },
            select: { id: true },
          })
          .then((existing) => {
            checks.transactionReference = existing
              ? {
                  available: false,
                  reason: "taken",
                  message:
                    "This UPI transaction reference has already been used for another active registration.",
                }
              : { available: true };
          })
      );
    }
  }

  if (tasks.length > 0) {
    await Promise.all(tasks);
  }

  return { checks };
}

/**
 * Batch duplicate check across all normalized participants (emails, phones, and non-null GitHubs).
 * Returns ALL conflicting fields cleanly without disclosing existing participant records.
 */
export async function checkParticipantsAgainstDatabase(
  normalizedParticipants: NormalizedParticipantPayload[]
): Promise<{
  ok: true;
} | {
  ok: false;
  status: 409;
  error: string;
  field: "email" | "phone" | "githubUsername";
  participantIndex: number;
  fieldErrors: DuplicateFieldError[];
}> {
  const emailList = normalizedParticipants.map((p) => p.normalizedEmail);
  const phoneList = normalizedParticipants.map((p) => p.normalizedPhone);
  const githubList = normalizedParticipants
    .map((p) => p.normalizedGithubUsername)
    .filter((gh): gh is string => Boolean(gh));

  const [existingEmails, existingPhones, existingGithubs] = await Promise.all([
    prisma.participant.findMany({
      where: { normalizedEmail: { in: emailList } },
      select: { normalizedEmail: true },
    }),
    prisma.participant.findMany({
      where: { normalizedPhone: { in: phoneList } },
      select: { normalizedPhone: true },
    }),
    githubList.length > 0
      ? prisma.participant.findMany({
          where: { normalizedGithubUsername: { in: githubList } },
          select: { normalizedGithubUsername: true },
        })
      : Promise.resolve([]),
  ]);

  const takenEmailSet = new Set(existingEmails.map((r) => r.normalizedEmail));
  const takenPhoneSet = new Set(existingPhones.map((r) => r.normalizedPhone));
  const takenGithubSet = new Set(
    existingGithubs
      .map((r) => r.normalizedGithubUsername)
      .filter((gh): gh is string => Boolean(gh))
  );

  const fieldErrors: DuplicateFieldError[] = [];

  normalizedParticipants.forEach((p, idx) => {
    if (takenEmailSet.has(p.normalizedEmail)) {
      fieldErrors.push({
        field: "email",
        participantIndex: idx,
        message: "This email address is already registered for this hackathon. Each participant may only register once.",
      });
    }
    if (takenPhoneSet.has(p.normalizedPhone)) {
      fieldErrors.push({
        field: "phone",
        participantIndex: idx,
        message: "This mobile number is already registered for this hackathon. Each participant may only register once.",
      });
    }
    if (p.normalizedGithubUsername && takenGithubSet.has(p.normalizedGithubUsername)) {
      fieldErrors.push({
        field: "githubUsername",
        participantIndex: idx,
        message: "This GitHub username is already registered for this hackathon. Each participant may only register once.",
      });
    }
  });

  if (fieldErrors.length === 0) {
    return { ok: true };
  }

  const primary = fieldErrors[0];
  return {
    ok: false,
    status: 409,
    error: primary.message,
    field: primary.field,
    participantIndex: primary.participantIndex,
    fieldErrors,
  };
}
