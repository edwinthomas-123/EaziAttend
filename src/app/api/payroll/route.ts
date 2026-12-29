import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PREVIEW_PAYROLL } from "@/lib/previewStore";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const month = new URL(req.url).searchParams.get("month") || new Date().toISOString().slice(0, 7);
  try {
    const where: Record<string, unknown> = { month };
    if (user.role === "EMPLOYEE") where.userId = user.id;
    else if (user.businessId) where.businessId = user.businessId;

    const summaries = await prisma.monthlyPayrollSummary.findMany({
      where,
      include: {
        user: { select: { name: true, employeeCode: true, designation: true, phone: true, salaryMode: true, baseSalary: true } },
      },
    });
    return NextResponse.json({ month, summaries });
  } catch {
    return NextResponse.json({ month, summaries: PREVIEW_PAYROLL });
  }
}
