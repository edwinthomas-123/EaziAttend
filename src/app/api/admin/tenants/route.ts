import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PREVIEW_TENANTS } from "@/lib/previewStore";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    const tenants = await prisma.business.findMany({
      include: { _count: { select: { users: true, branches: true, attendance: true } } },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ tenants });
  } catch {
    return NextResponse.json({ tenants: PREVIEW_TENANTS });
  }
}
