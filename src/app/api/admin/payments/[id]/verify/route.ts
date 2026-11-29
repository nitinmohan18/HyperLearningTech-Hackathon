import { NextRequest, NextResponse, after } from "next/server";
import { verifyAdminRequest } from "@/lib/admin";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/security";
import { AdminPaymentVerifySchema } from "@/lib/validations";
import { processEmailOutbox } from "@/lib/email-outbox";
import { isSelfReferralParticipant } from "@/lib/ambassadors";
import { formatPaise } from "@/lib/coupons";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.message }, { status: auth.status });
    }

    const { id } = await params;
    const cleanId = id.trim();

    const body = await req.json().catch(() => ({}));
    const parsed = AdminPaymentVerifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payload" },
        { status: 400 }
      );
    }

    // Find payment by UUID (payment id or registration id) or registration number
    const payment = await prisma.payment.findFirst({
      where: isUuid(cleanId)
        ? {
            OR: [{ id: cleanId }, { registrationId: cleanId }],
          }
        : {
            registration: {
              registrationNumber: cleanId.toUpperCase(),
            },
          },
      include: {
        registration: {
          include: {
            ambassador: true,
            participants: {
              orderBy: { sortOrder: "asc" },
            },
          },
        },
      },
    });

    if (!payment) {
      return NextResponse.json({ error: "Payment record not found" }, { status: 404 });
    }

    if (payment.registration.status === "CANCELLED") {
      return NextResponse.json(
        { error: "Cannot verify payment for a cancelled registration." },
        { status: 400 }
      );
    }

    const updatedPayment = await prisma.$transaction(async (tx) => {
      const verified = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "VERIFIED",
          verifiedAt: payment.verifiedAt ?? new Date(),
          verifiedBy: parsed.data.verifiedBy || "Organiser",
          note: parsed.data.note || payment.note,
        },
      });

      // Confirm spot atomically upon payment verification
      const confirmedReg = await tx.registration.update({
        where: { id: payment.registrationId },
        data: {
          status: "CONFIRMED",
          confirmedAt: payment.registration.confirmedAt ?? new Date(),
        },
      });

      // Record ambassador commission ONLY upon payment verification (never before) and block self-referrals
      const ambassador = payment.registration.ambassador;
      const isSelfRef =
        ambassador &&
        isSelfReferralParticipant(
          ambassador,
          payment.registration.participants.map((p) => p.normalizedEmail),
          payment.registration.participants.map((p) => p.normalizedPhone)
        );
      if (ambassador && ambassador.isActive && payment.registration.referralCode && !isSelfRef) {
        const envCommission = Number(process.env.AMBASSADOR_COMMISSION_PAISE || 0);
        const amountPaise =
          ambassador.commissionPaise > 0
            ? ambassador.commissionPaise
            : Number.isFinite(envCommission) && envCommission > 0
              ? Math.floor(envCommission)
              : 0;

        await tx.ambassadorCommission.upsert({
          where: { registrationId: payment.registrationId },
          create: {
            ambassadorId: ambassador.id,
            registrationId: payment.registrationId,
            referralCode: payment.registration.referralCode,
            amountPaise,
            status: "PENDING",
          },
          update: {},
        });
      }

      // Queue official confirmation email idempotently for the team leader
      const leader = payment.registration.participants[0];
      if (leader) {
        const existingConfEmail = await tx.emailOutbox.findFirst({
          where: {
            registrationId: payment.registrationId,
            emailType: "SPOT_CONFIRMED",
          },
          select: { id: true },
        });

        if (!existingConfEmail) {
          await tx.emailOutbox.create({
            data: {
              registrationId: payment.registrationId,
              recipient: leader.email,
              emailType: "SPOT_CONFIRMED",
              payload: {
                registrationNumber: confirmedReg.registrationNumber,
                type: confirmedReg.type,
                teamName: confirmedReg.teamName,
                leaderName: leader.fullName,
                feeFormatted: formatPaise(confirmedReg.feePaise),
                transactionReference: payment.transactionReference || null,
              },
              status: "PENDING",
            },
          });
        }
      }

      return verified;
    }, { maxWait: 10000, timeout: 20000 });

    after(async () => {
      try {
        await processEmailOutbox(payment.registrationId);
      } catch (err) {
        console.error(
          "Payment verification confirmation email dispatch error:",
          err instanceof Error ? err.message : "unknown"
        );
      }
    });

    return NextResponse.json({
      success: true,
      payment: updatedPayment,
    });
  } catch (err) {
    console.error("POST /api/admin/payments/[id]/verify error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json({ error: "Failed to verify payment" }, { status: 500 });
  }
}
