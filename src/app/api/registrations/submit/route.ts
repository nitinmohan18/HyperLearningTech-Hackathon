import { NextRequest, NextResponse, after } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { RATE_LIMITS, EVENT_DETAILS, PROPOSAL_LIMITS } from "@/lib/constants";
import {
  RegistrationSubmitSchema,
  normalizeEmail,
  normalizePhone,
  normalizeGithub,
  cleanGithubUsername,
} from "@/lib/validations";
import { prisma } from "@/lib/prisma";
import { getOrganizerEmails, processEmailOutbox } from "@/lib/email-outbox";
import { generateRegistrationNumber } from "@/lib/draft";
import { getObjectMetadata, getObjectBuffer, deleteObject } from "@/lib/b2";
import { validateProposalBuffer } from "@/lib/file-validator";
import { verifyGithubUserExists } from "@/lib/github";
import { verifyTurnstileToken } from "@/lib/turnstile";
import {
  formatPaise,
  resolveRegistrationPricing,
} from "@/lib/coupons";

export const dynamic = "force-dynamic";

class CouponRedemptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CouponRedemptionError";
  }
}

function mapZodIssueToField(path: PropertyKey[]): {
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

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const rate = await checkRateLimit(
      `submit:${ip}`,
      RATE_LIMITS.FINAL_SUBMIT.points,
      RATE_LIMITS.FINAL_SUBMIT.windowSeconds
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many submission attempts. Please wait a minute." },
        { status: 429 }
      );
    }

    // 1. Validate request body using Zod
    const body = await req.json().catch(() => ({}));
    const parsed = RegistrationSubmitSchema.safeParse(body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const primary = mapZodIssueToField(issue?.path || []);
      const fieldErrors = parsed.error.issues.map((iss) => ({
        ...mapZodIssueToField(iss.path),
        message: iss.message,
      }));
      return NextResponse.json(
        {
          error: issue?.message || "Validation failed",
          field: primary.field,
          participantIndex: primary.participantIndex,
          fieldErrors,
          ...(process.env.NODE_ENV !== "production" ? { details: parsed.error.format() } : {}),
        },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // 1b. Verify Cloudflare Turnstile token when TURNSTILE_SECRET_KEY is configured
    const turnstile = await verifyTurnstileToken(data.turnstileToken, ip);
    if (!turnstile.valid) {
      return NextResponse.json(
        { error: turnstile.error || "Security verification failed. Please retry." },
        { status: 403 }
      );
    }

    // 2. Idempotency check: if client sent an idempotency key that was already registered
    if (data.idempotencyKey) {
      const existingByIdempotency = await prisma.registration.findUnique({
        where: { idempotencyKey: data.idempotencyKey },
        include: {
          payment: true,
          emailOutbox: {
            where: { emailType: "PARTICIPANT_ACK" },
            select: { status: true },
            take: 1,
          },
        },
      });

      if (existingByIdempotency) {
        const ackStatus = existingByIdempotency.emailOutbox[0]?.status;
        const emailStatus =
          ackStatus === "SENT"
            ? "SENT"
            : ackStatus === "FAILED"
              ? "RETRY_SCHEDULED"
              : "QUEUED";

        return NextResponse.json({
          success: true,
          alreadySubmitted: true,
          registrationNumber: existingByIdempotency.registrationNumber,
          teamName: existingByIdempotency.teamName,
          status: existingByIdempotency.status,
          originalFeePaise: existingByIdempotency.originalFeePaise,
          discountPaise: existingByIdempotency.discountPaise,
          feePaise: existingByIdempotency.feePaise,
          originalFeeFormatted: formatPaise(existingByIdempotency.originalFeePaise),
          discountFormatted:
            existingByIdempotency.discountPaise > 0
              ? formatPaise(existingByIdempotency.discountPaise)
              : null,
          feeFormatted: formatPaise(existingByIdempotency.feePaise),
          couponCode: existingByIdempotency.couponCode,
          referralCode: existingByIdempotency.referralCode,
          paymentStatus: existingByIdempotency.payment?.status ?? "PENDING",
          emailStatus,
        });
      }
    }

    // 2b. Prevent duplicate active payment transaction references across different registrations
    const normalizedTxRef = data.transactionReference?.trim() || null;
    const normalizedActiveTxRef = normalizedTxRef ? normalizedTxRef.toUpperCase() : null;
    if (normalizedActiveTxRef && normalizedActiveTxRef.length >= 4) {
      const existingTxRef = await prisma.payment.findUnique({
        where: { activeTransactionReference: normalizedActiveTxRef },
        select: { id: true },
      });
      if (existingTxRef) {
        return NextResponse.json(
          {
            error: "This UPI transaction reference has already been used for another active registration.",
            field: "transactionReference",
          },
          { status: 409 }
        );
      }
    }

    // 3. Normalise all participant identities (members 2–4 may omit GitHub username)
    const normalizedParticipants = data.participants.map((p, idx) => {
      const cleanHandle =
        typeof p.githubUsername === "string" && p.githubUsername.trim().length > 0
          ? cleanGithubUsername(p.githubUsername)
          : null;
      return {
        ...p,
        githubUsername: cleanHandle,
        role: idx === 0 ? ("LEADER" as const) : ("MEMBER" as const),
        sortOrder: idx,
        normalizedEmail: normalizeEmail(p.email),
        normalizedPhone: normalizePhone(p.phone),
        normalizedGithubUsername: cleanHandle ? normalizeGithub(cleanHandle) : null,
      };
    });

    // 4. Check for existing participant identities globally across all registrations
    const emailList = normalizedParticipants.map((p) => p.normalizedEmail);
    const phoneList = normalizedParticipants.map((p) => p.normalizedPhone);
    const githubList = normalizedParticipants
      .map((p) => p.normalizedGithubUsername)
      .filter((gh): gh is string => Boolean(gh));

    const [existingEmail, existingPhone, existingGithub] = await Promise.all([
      prisma.participant.findFirst({
        where: { normalizedEmail: { in: emailList } },
      }),
      prisma.participant.findFirst({
        where: { normalizedPhone: { in: phoneList } },
      }),
      githubList.length > 0
        ? prisma.participant.findFirst({
            where: { normalizedGithubUsername: { in: githubList } },
          })
        : Promise.resolve(null),
    ]);

    if (existingEmail) {
      const idx = normalizedParticipants.findIndex(
        (p) => p.normalizedEmail === existingEmail.normalizedEmail
      );
      return NextResponse.json(
        {
          error: `The email address '${existingEmail.email}' is already registered for this hackathon. Each participant may only register once.`,
          field: "email",
          participantIndex: idx >= 0 ? idx : 0,
        },
        { status: 409 }
      );
    }

    if (existingPhone) {
      const idx = normalizedParticipants.findIndex(
        (p) => p.normalizedPhone === existingPhone.normalizedPhone
      );
      return NextResponse.json(
        {
          error: `The phone number '${existingPhone.phone}' is already registered for this hackathon. Each participant may only register once.`,
          field: "phone",
          participantIndex: idx >= 0 ? idx : 0,
        },
        { status: 409 }
      );
    }

    if (existingGithub) {
      const idx = normalizedParticipants.findIndex(
        (p) => p.normalizedGithubUsername === existingGithub.normalizedGithubUsername
      );
      return NextResponse.json(
        {
          error: `The GitHub username '@${existingGithub.githubUsername}' is already registered for this hackathon. Each participant may only register once.`,
          field: "githubUsername",
          participantIndex: idx >= 0 ? idx : 0,
        },
        { status: 409 }
      );
    }

    // 4b. Verify Team Leader GitHub account existence via API (fails open if GitHub is unavailable;
    // team members 2–4 have optional GitHub usernames and never trigger GitHub API lookups).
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
            error: `GitHub account '@${leaderParticipant.githubUsername}' was not found. Please select or enter an existing GitHub username.`,
            field: "githubUsername",
            participantIndex: 0,
          },
          { status: 400 }
        );
      }
    }

    // 5. If proposal file was uploaded, download and validate binary signature and page count
    let proposalBuffer: Buffer | null = null;
    let proposalValidation: { valid: boolean; mimeType?: string; pageCount?: number; error?: string } | null = null;

    if (data.proposal?.storageKey) {
      const storageKey = data.proposal.storageKey;
      const keyPattern = /^proposals\/uploads\/[a-f0-9]{32,64}\.(pdf|pptx)$/i;
      if (!keyPattern.test(storageKey)) {
        return NextResponse.json(
          { error: "Invalid proposal storage key format.", field: "proposal" },
          { status: 400 }
        );
      }

      // Prevent reusing or hijacking a proposal key already attached to another registration
      const existingProposalFile = await prisma.proposalFile.findUnique({
        where: { storageKey },
      });
      if (existingProposalFile) {
        return NextResponse.json(
          {
            error: "This proposal file has already been registered with another submission.",
            field: "proposal",
          },
          { status: 409 }
        );
      }

      try {
        // Verify object size via HEAD before streaming into memory to prevent DoS / OOM
        const metadata = await getObjectMetadata(storageKey);
        const remoteSize = metadata.ContentLength ?? 0;
        if (remoteSize <= 0 || remoteSize > PROPOSAL_LIMITS.MAX_FILE_BYTES) {
          await deleteObject(storageKey).catch(() => {});
          return NextResponse.json(
            {
              error: `Uploaded file size must be between 1 byte and ${PROPOSAL_LIMITS.MAX_FILE_BYTES / (1024 * 1024)} MB.`,
              field: "proposal",
            },
            { status: 400 }
          );
        }

        proposalBuffer = await getObjectBuffer(storageKey);
        proposalValidation = await validateProposalBuffer(proposalBuffer);

        if (!proposalValidation.valid) {
          await deleteObject(storageKey).catch(() => {});
          return NextResponse.json(
            {
              error: proposalValidation.error || "Invalid proposal deck. Maximum 7 pages/slides allowed.",
              field: "proposal",
            },
            { status: 400 }
          );
        }
      } catch (err: any) {
        console.error("Proposal file verification error:", err);
        return NextResponse.json(
          {
            error: "Failed to verify proposal file in storage. Please re-upload your proposal.",
            field: "proposal",
          },
          { status: 400 }
        );
      }
    }

    const baseOriginalFeePaise =
      data.type === "SOLO" ? EVENT_DETAILS.soloFeePaise : EVENT_DETAILS.squadFeePaise;
    const pricing = await resolveRegistrationPricing({
      originalFeePaise: baseOriginalFeePaise,
      rawCouponCode: data.couponCode,
      rawReferralCode: data.referralCode,
    });

    if (!pricing.ok) {
      return NextResponse.json(
        {
          error: pricing.error,
          field: pricing.field,
          ...(pricing.missingQrAsset ? { missingQrAsset: pricing.missingQrAsset } : {}),
        },
        { status: pricing.status }
      );
    }

    const originalFeePaise = pricing.originalFeePaise;
    const discountPaise = pricing.discountPaise;
    const finalFeePaise = pricing.finalPayablePaise;
    const validatedCouponId = pricing.coupon?.id ?? null;
    const validatedCouponCode = pricing.coupon?.code ?? null;
    const validatedCouponMaxUses = pricing.coupon?.maxUses ?? null;
    const validatedAmbassadorId = pricing.ambassador?.id ?? null;
    const validatedReferralCode = pricing.ambassador?.referralCode ?? null;

    const originalFeeFormatted = formatPaise(originalFeePaise);
    const discountFormatted = discountPaise > 0 ? formatPaise(discountPaise) : null;
    const feeFormatted = formatPaise(finalFeePaise);

    // 6. Generate collision-resistant registration number
    let registrationNumber = generateRegistrationNumber();
    for (let i = 0; i < 3; i++) {
      const collision = await prisma.registration.findUnique({
        where: { registrationNumber },
      });
      if (!collision) break;
      registrationNumber = generateRegistrationNumber();
    }

    // 7. Execute atomic PostgreSQL transaction
    const submissionResult = await prisma.$transaction(async (tx) => {
      // Atomically claim coupon slot under concurrency lock if a coupon is applied
      if (validatedCouponId) {
        const now = new Date();
        const claimed = await tx.coupon.updateMany({
          where: {
            id: validatedCouponId,
            isActive: true,
            ...(validatedCouponMaxUses !== null
              ? { usedCount: { lt: validatedCouponMaxUses } }
              : {}),
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          },
          data: {
            usedCount: { increment: 1 },
          },
        });

        if (claimed.count === 0) {
          throw new CouponRedemptionError(
            "This coupon code has expired, became inactive, or reached its usage limit."
          );
        }
      }

      // Create new Registration with status SUBMITTED
      const newRegistration = await tx.registration.create({
        data: {
          registrationNumber,
          type: data.type,
          teamName: data.teamName.trim(),
          status: "SUBMITTED",
          originalFeePaise,
          discountPaise,
          feePaise: finalFeePaise,
          couponId: validatedCouponId,
          couponCode: validatedCouponCode,
          ambassadorId: validatedAmbassadorId,
          referralCode: validatedReferralCode,
          projectTitle: data.projectTitle ?? null,
          techStack: data.techStack ?? null,
          problemStatement: data.problemStatement ?? null,
          existingCodeDisclosure: data.existingCodeDisclosure ?? null,
          aiUsageDisclosure: data.aiUsageDisclosure ?? null,
          submittedAt: new Date(),
          idempotencyKey: data.idempotencyKey || null,
        },
      });

      // Create Participants cleanly in a single batch INSERT
      await tx.participant.createMany({
        data: normalizedParticipants.map((p) => ({
          registrationId: newRegistration.id,
          role: p.role,
          fullName: p.fullName,
          email: p.email,
          normalizedEmail: p.normalizedEmail,
          phone: p.phone,
          normalizedPhone: p.normalizedPhone,
          college: p.college,
          githubUsername: p.githubUsername,
          normalizedGithubUsername: p.normalizedGithubUsername,
          sortOrder: p.sortOrder,
        })),
      });

      // Create Payment with server-authoritative final expected amount + DB-enforced active UTR
      await tx.payment.create({
        data: {
          registrationId: newRegistration.id,
          expectedPaise: finalFeePaise,
          transactionReference: data.transactionReference || null,
          activeTransactionReference: normalizedActiveTxRef,
          status: "PENDING",
        },
      });

      // If proposal verified, attach ProposalFile record
      if (data.proposal && proposalBuffer && proposalValidation?.valid) {
        await tx.proposalFile.create({
          data: {
            registrationId: newRegistration.id,
            storageKey: data.proposal.storageKey,
            originalName: data.proposal.originalName || "proposal.pdf",
            mimeType: proposalValidation.mimeType!,
            sizeBytes: proposalBuffer.length,
            pageCount: proposalValidation.pageCount!,
          },
        });
      }

      const leader = normalizedParticipants[0];
      const organizerEmails = getOrganizerEmails();
      const appUrl = process.env.APP_URL || "https://hackathon.hyperlearningtech.in";

      const ownerNoticePayload = {
        registrationNumber: newRegistration.registrationNumber,
        type: newRegistration.type,
        teamName: newRegistration.teamName,
        feeFormatted,
        originalFeeFormatted,
        discountFormatted,
        couponCode: validatedCouponCode,
        referralCode: validatedReferralCode,
        submittedAt: newRegistration.submittedAt?.toISOString() || new Date().toISOString(),
        projectTitle: newRegistration.projectTitle ?? null,
        techStack: newRegistration.techStack ?? null,
        problemStatement: newRegistration.problemStatement ?? null,
        transactionReference: data.transactionReference || null,
        proposalFileName: data.proposal?.originalName || null,
        participants: normalizedParticipants.map((p) => ({
          fullName: p.fullName,
          email: p.email,
          phone: p.phone,
          college: p.college,
          githubUsername: p.githubUsername,
          role: p.role,
        })),
        adminUrl: `${appUrl}/admin/registrations`,
      };

      // Queue Participant Acknowledgement (leader) AND single Organizer notification atomically
      await tx.emailOutbox.createMany({
        data: [
          {
            registrationId: newRegistration.id,
            recipient: leader.email,
            emailType: "PARTICIPANT_ACK" as const,
            payload: {
              registrationNumber: newRegistration.registrationNumber,
              type: newRegistration.type,
              teamName: newRegistration.teamName,
              leaderName: leader.fullName,
              feeFormatted,
              originalFeeFormatted,
              discountFormatted,
              couponCode: validatedCouponCode,
              referralCode: validatedReferralCode,
              transactionReference: data.transactionReference || null,
            },
            status: "PENDING" as const,
          },
          ...organizerEmails.map((organizerRecipient) => ({
            registrationId: newRegistration.id,
            recipient: organizerRecipient,
            emailType: "OWNER_NOTICE" as const,
            payload: ownerNoticePayload,
            status: "PENDING" as const,
          })),
        ],
      });

      return newRegistration;
    }, { maxWait: 10000, timeout: 25000 });

    // 8. Dispatch committed outbox emails immediately with bounded wait so we report honest emailStatus,
    // while after() guarantees completion if delivery takes longer than 2.5s.
    let emailStatus: "SENT" | "QUEUED" | "RETRY_SCHEDULED" = "QUEUED";
    const emailPromise = processEmailOutbox(submissionResult.id).catch((err) => {
      console.error(
        "Immediate email outbox dispatch error:",
        err instanceof Error ? err.message : "unknown"
      );
      return { processed: 0, sent: 0, failed: 1 };
    });

    const emailOutcome = await Promise.race([
      emailPromise.then((res) => ({ timedOut: false as const, res })),
      new Promise<{ timedOut: true }>((resolve) =>
        setTimeout(() => resolve({ timedOut: true }), 2500)
      ),
    ]);

    if (emailOutcome.timedOut) {
      after(async () => {
        await emailPromise;
      });
      emailStatus = "QUEUED";
    } else if (emailOutcome.res.failed > 0 && emailOutcome.res.sent === 0) {
      emailStatus = "RETRY_SCHEDULED";
    } else if (emailOutcome.res.sent > 0) {
      const ackRow = await prisma.emailOutbox.findFirst({
        where: {
          registrationId: submissionResult.id,
          emailType: "PARTICIPANT_ACK",
        },
        select: { status: true },
      });
      emailStatus =
        ackRow?.status === "SENT"
          ? "SENT"
          : ackRow?.status === "FAILED"
            ? "RETRY_SCHEDULED"
            : "QUEUED";
    }

    // 9. Return actual committed registration response
    return NextResponse.json({
      success: true,
      registrationNumber: submissionResult.registrationNumber,
      teamName: submissionResult.teamName,
      status: submissionResult.status,
      paymentStatus: "PENDING",
      emailStatus,
      originalFeePaise: submissionResult.originalFeePaise,
      discountPaise: submissionResult.discountPaise,
      feePaise: submissionResult.feePaise,
      originalFeeFormatted,
      discountFormatted,
      feeFormatted,
      couponCode: submissionResult.couponCode,
      referralCode: submissionResult.referralCode,
    });
  } catch (err: any) {
    console.error("POST /api/registrations/submit error:", err instanceof Error ? err.message : "unknown");

    if (err instanceof CouponRedemptionError) {
      return NextResponse.json(
        { error: err.message, field: "couponCode" },
        { status: 409 }
      );
    }

    // Catch database-level unique constraint violations
    if (err.code === "P2002") {
      const targets = err.meta?.target;
      const targetStr = Array.isArray(targets) ? targets.join(", ") : String(targets);
      if (targetStr.includes("activeTransactionReference")) {
        return NextResponse.json(
          { error: "This UPI transaction reference has already been used for another active registration.", field: "transactionReference" },
          { status: 409 }
        );
      }
      if (targetStr.includes("normalizedEmail")) {
        return NextResponse.json(
          { error: "One of the submitted email addresses is already registered for this hackathon.", field: "email" },
          { status: 409 }
        );
      }
      if (targetStr.includes("normalizedPhone")) {
        return NextResponse.json(
          { error: "One of the submitted phone numbers is already registered for this hackathon.", field: "phone" },
          { status: 409 }
        );
      }
      if (targetStr.includes("normalizedGithubUsername")) {
        return NextResponse.json(
          { error: "One of the submitted GitHub usernames is already registered for this hackathon.", field: "githubUsername" },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: "A participant with these unique credentials has already registered." },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: "An unexpected error occurred during submission. Please try again." },
      { status: 500 }
    );
  }
}
