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

    const ambassadors = await prisma.ambassador.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        referralCode: true,
        fullName: true,
        email: true,
        whatsapp: true,
        background: true,
        organization: true,
        isActive: true,
        commissionPaise: true,
        createdAt: true,
        _count: {
          select: {
            registrations: true,
            commissions: true,
          },
        },
      },
    });

    return NextResponse.json({ ambassadors });
  } catch (err) {
    console.error(
      "GET /api/admin/ambassadors error:",
      err instanceof Error ? err.message : "unknown"
    );
    return NextResponse.json(
      { error: "Failed to fetch ambassadors" },
      { status: 500 }
    );
  }
}
