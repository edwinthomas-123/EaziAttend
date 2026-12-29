import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  generateRotatingQrToken,
  generateStaticQrToken,
} from "@/lib/qr-hmac";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || !user.businessId || !user.business) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!["OWNER", "MANAGER"].includes(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const requestedBranchId = searchParams.get("branchId") || user.branchId;

  const branches = await prisma.branch.findMany({
    where: { businessId: user.businessId },
    orderBy: { createdAt: "asc" },
  });

  if (branches.length === 0) {
    return NextResponse.json({ error: "No branches found" }, { status: 404 });
  }

  const branch =
    branches.find((b) => b.id === requestedBranchId) ?? branches[0];

  const rotating = generateRotatingQrToken({
    businessId: user.businessId,
    branchId: branch.id,
    hmacSecret: user.business.hmacSecret,
    refreshSeconds: branch.qrRefreshSeconds,
  });

  const staticToken = branch.allowStaticQr
    ? generateStaticQrToken({
        businessId: user.businessId,
        branchId: branch.id,
        hmacSecret: user.business.hmacSecret,
      })
    : null;

  // Recent today check-ins for live kiosk feed
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;

  const recentPunches = await prisma.attendanceRecord.findMany({
    where: {
      businessId: user.businessId,
      branchId: branch.id,
      date: today,
    },
    include: {
      user: {
        select: { name: true, employeeCode: true, designation: true },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 8,
  });

  return NextResponse.json({
    branch,
    branches: branches.map((b) => ({ id: b.id, name: b.name })),
    tokenString: rotating.tokenString,
    expiresInSeconds: rotating.expiresInSeconds,
    refreshSeconds: branch.qrRefreshSeconds,
    staticToken,
    recentPunches,
  });
}
