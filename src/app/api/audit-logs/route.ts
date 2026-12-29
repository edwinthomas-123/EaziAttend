import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const logs = await prisma.auditLog.findMany({
      where: user.businessId ? { businessId: user.businessId } : {},
      include: { actor: { select: { name: true, role: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return NextResponse.json({ logs });
  } catch {
    return NextResponse.json({
      logs: [
        {
          id: "log-1",
          action: "PREVIEW_MODE",
          targetType: "SYSTEM",
          targetId: "local",
          reason: "Running locally with preview dataset (connect PostgreSQL for live writes).",
          createdAt: new Date().toISOString(),
          actor: { name: user.name, role: user.role },
        },
      ],
    });
  }
}
