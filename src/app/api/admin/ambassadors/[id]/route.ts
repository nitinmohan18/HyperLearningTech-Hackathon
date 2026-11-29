import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest } from "@/lib/admin";
import { isUuid } from "@/lib/security";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const AdminAmbassadorPatchSchema = z.object({
  isActive: z.boolean(),
});

export async function PATCH(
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
    if (!isUuid(cleanId)) {
      return NextResponse.json({ error: "Invalid ambassador ID format" }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = AdminAmbassadorPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid status payload" }, { status: 400 });
    }

    const existing = await prisma.ambassador.findUnique({
      where: { id: cleanId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Ambassador not found" }, { status: 404 });
    }

    const updated = await prisma.ambassador.update({
      where: { id: cleanId },
      data: { isActive: parsed.data.isActive },
      select: {
        id: true,
        referralCode: true,
        fullName: true,
        isActive: true,
      },
    });

    return NextResponse.json({ success: true, ambassador: updated });
  } catch (err) {
    console.error(
      "PATCH /api/admin/ambassadors/[id] error:",
      err instanceof Error ? err.message : "unknown"
    );
    return NextResponse.json(
      { error: "Failed to update ambassador status" },
      { status: 500 }
    );
  }
}
