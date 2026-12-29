import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PREVIEW_LEAVES } from "@/lib/previewStore";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const where: Record<string, unknown> = {};
    if (user.role === "EMPLOYEE") where.userId = user.id;
    else if (user.businessId) where.businessId = user.businessId;

    const leaves = await prisma.leaveRequest.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, employeeCode: true, designation: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ leaves });
  } catch {
    return NextResponse.json({ leaves: PREVIEW_LEAVES });
  }
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const leave = await prisma.leaveRequest.create({
      data: {
        businessId: user.businessId!,
        userId: user.id,
        type: body.type,
        startDate: body.startDate,
        endDate: body.endDate,
        daysCount: Number(body.daysCount) || 1,
        reason: String(body.reason || ""),
      },
    });
    return NextResponse.json({ leave }, { status: 201 });
  } catch {
    return NextResponse.json({ leave: { id: `lv-${Date.now()}`, status: "PENDING" }, preview: true }, { status: 201 });
  }
}
