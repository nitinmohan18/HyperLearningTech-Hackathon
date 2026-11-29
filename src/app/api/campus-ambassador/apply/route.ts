import { NextRequest, NextResponse, after } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { RATE_LIMITS } from "@/lib/constants";
import { AmbassadorApplySchema } from "@/lib/validations";
import { verifySameOriginRequest } from "@/lib/registration-checks";
import { createActiveAmbassadorWithWelcomeEmail } from "@/lib/ambassadors";
import { processEmailOutbox } from "@/lib/email-outbox";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const originCheck = verifySameOriginRequest(req);
    if (!originCheck.allowed) {
      return NextResponse.json(
        { error: originCheck.reason || "Forbidden" },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    const ip = getClientIp(req.headers);
    const rate = await checkRateLimit(
      `ambassador_apply:${ip}`,
      RATE_LIMITS.AMBASSADOR_APPLY.points,
      RATE_LIMITS.AMBASSADOR_APPLY.windowSeconds
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many ambassador applications from this network. Please wait a few minutes." },
        { status: 429, headers: { "Cache-Control": "no-store" } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const parsed = AmbassadorApplySchema.safeParse(body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const fieldErrors = parsed.error.issues.map((iss) => ({
        field: String(iss.path[0] || "form"),
        message: iss.message,
      }));
      return NextResponse.json(
        {
          error: issue?.message || "Please complete all required application fields.",
          field: String(issue?.path[0] || "form"),
          fieldErrors,
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const result = await createActiveAmbassadorWithWelcomeEmail({
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      whatsapp: parsed.data.whatsapp,
      background: parsed.data.background,
      organization: parsed.data.organization ?? null,
      idempotencyKey: parsed.data.idempotencyKey ?? null,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          error: result.error,
          ...(result.field ? { field: result.field } : {}),
        },
        { status: result.status, headers: { "Cache-Control": "no-store" } }
      );
    }

    // Dispatch targeted ambassador welcome & admin emails directly so nullable-registrationId
    // jobs are never starved behind unrelated backlog items.
    let emailStatus: "SENT" | "QUEUED" | "RETRY_SCHEDULED" = "QUEUED";
    if (!result.alreadyRegistered && result.outboxIds.length > 0) {
      const emailPromise = processEmailOutbox({ outboxIds: result.outboxIds }).catch((err) => {
        console.error(
          "Immediate ambassador welcome email dispatch error:",
          err instanceof Error ? err.message : "unknown"
        );
        return { processed: 0, sent: 0, failed: 1, deferredByQuota: 0 };
      });

      const outcome = await Promise.race([
        emailPromise.then((res) => ({ timedOut: false as const, res })),
        new Promise<{ timedOut: true }>((resolve) =>
          setTimeout(() => resolve({ timedOut: true }), 5500)
        ),
      ]);

      if (outcome.timedOut) {
        after(async () => {
          await emailPromise;
        });
        emailStatus = "QUEUED";
      } else if (outcome.res.failed > 0 && outcome.res.sent === 0) {
        emailStatus = "RETRY_SCHEDULED";
      } else if (outcome.res.sent > 0) {
        emailStatus = "SENT";
      }
    }

    return NextResponse.json(
      {
        success: true,
        alreadyRegistered: result.alreadyRegistered,
        emailStatus,
        ambassador: {
          fullName: result.ambassador.fullName,
          referralCode: result.ambassador.referralCode,
          registrationUrl: result.ambassador.registrationUrl,
        },
      },
      { status: result.alreadyRegistered ? 200 : 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error(
      "POST /api/campus-ambassador/apply error:",
      err instanceof Error ? err.message : "unknown"
    );
    return NextResponse.json(
      { error: "Unable to complete Campus Ambassador registration right now. Please try again." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
