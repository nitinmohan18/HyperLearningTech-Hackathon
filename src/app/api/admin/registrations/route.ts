import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.message }, { status: auth.status });
    }

    const { searchParams } = new URL(req.url);
    const rawSearch = searchParams.get("search")?.trim() || "";
    const rawStatus = searchParams.get("status")?.trim().toUpperCase() || "ALL";
    const rawType = searchParams.get("type")?.trim().toUpperCase() || "ALL";
    const rawPage = Number.parseInt(searchParams.get("page") || "1", 10);
    const rawLimit = Number.parseInt(searchParams.get("limit") || "50", 10);
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
    const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, rawLimit)) : 50;

    // Whitelist validate status and type to prevent query enum errors
    const validStatuses = ["ALL", "DRAFT", "SUBMITTED", "PAYMENT_REJECTED", "CONFIRMED", "CANCELLED"];
    const validTypes = ["ALL", "SOLO", "SQUAD"];

    const status = validStatuses.includes(rawStatus) ? rawStatus : "ALL";
    const type = validTypes.includes(rawType) ? rawType : "ALL";

    // Bound search query length to 100 characters to prevent expensive ILIKE pattern queries
    const search = rawSearch.slice(0, 100);

    const where: any = {
      // Exclude abandoned/unsubmitted drafts from participant roster by default unless specified
      status: status !== "ALL" ? status : { not: "DRAFT" },
    };

    if (type !== "ALL") {
      where.type = type;
    }

    if (search) {
      where.OR = [
        { registrationNumber: { contains: search, mode: "insensitive" } },
        { teamName: { contains: search, mode: "insensitive" } },
        { projectTitle: { contains: search, mode: "insensitive" } },
        {
          participants: {
            some: {
              OR: [
                { fullName: { contains: search, mode: "insensitive" } },
                { email: { contains: search, mode: "insensitive" } },
                { githubUsername: { contains: search, mode: "insensitive" } },
              ],
            },
          },
        },
      ];
    }

    const [total, registrations, groupedStats, paymentPendingCount] = await Promise.all([
      prisma.registration.count({ where }),
      prisma.registration.findMany({
        where,
        select: {
          id: true,
          registrationNumber: true,
          type: true,
          teamName: true,
          status: true,
          originalFeePaise: true,
          discountPaise: true,
          feePaise: true,
          couponCode: true,
          referralCode: true,
          projectTitle: true,
          techStack: true,
          problemStatement: true,
          existingCodeDisclosure: true,
          aiUsageDisclosure: true,
          createdAt: true,
          submittedAt: true,
          confirmedAt: true,
          participants: {
            orderBy: { sortOrder: "asc" },
          },
          payment: true,
          proposalFile: true,
          emailOutbox: {
            select: {
              id: true,
              recipient: true,
              emailType: true,
              status: true,
              retryCount: true,
              lastError: true,
              sentAt: true,
            },
          },
        },
        orderBy: { submittedAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.registration.groupBy({
        by: ["status", "type"],
        where: { status: { not: "DRAFT" } },
        _count: { _all: true },
      }),
      prisma.payment.count({ where: { status: "PENDING" } }),
    ]);

    let totalSubmitted = 0;
    let totalConfirmed = 0;
    let totalSolo = 0;
    let totalSquad = 0;

    for (const row of groupedStats) {
      const count = row._count._all;
      if (row.status === "SUBMITTED") totalSubmitted += count;
      if (row.status === "CONFIRMED") totalConfirmed += count;
      if (row.type === "SOLO") totalSolo += count;
      if (row.type === "SQUAD") totalSquad += count;
    }

    return NextResponse.json({
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      stats: {
        totalSubmitted,
        totalConfirmed,
        totalSolo,
        totalSquad,
        paymentPendingCount,
      },
      registrations,
    });
  } catch (err) {
    console.error("GET /api/admin/registrations error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json({ error: "Failed to fetch registrations" }, { status: 500 });
  }
}
