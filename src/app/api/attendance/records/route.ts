import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PREVIEW_RECORDS } from "@/lib/previewStore";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const url = new URL(req.url);
    const date = url.searchParams.get("date");
    const month = url.searchParams.get("month");
    const where: Record<string, unknown> = {};
    if (user.role === "EMPLOYEE") where.userId = user.id;
    else if (user.businessId) where.businessId = user.businessId;
    if (date) where.date = date;
    else if (month) where.date = { startsWith: month };

    const records = await prisma.attendanceRecord.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, employeeCode: true, designation: true, role: true } },
        branch: { select: { id: true, name: true } },
      },
      orderBy: [{ date: "desc" }, { punchInAt: "desc" }],
      take: 500,
    });
    return NextResponse.json({ records });
  } catch {
    const filtered = user.role === "EMPLOYEE"
      ? PREVIEW_RECORDS.filter((r) => r.user.id === user.id)
      : PREVIEW_RECORDS;
    return NextResponse.json({ records: filtered });
  }
}
