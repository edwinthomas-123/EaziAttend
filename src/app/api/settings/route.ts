import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PREVIEW_BRANCH, PREVIEW_BUSINESS, PREVIEW_SHIFT, PREVIEW_USERS } from "@/lib/previewStore";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    if (!user.businessId) return NextResponse.json({ error: "No business workspace" }, { status: 400 });
    const [business, branches, shifts, employees, holidays] = await Promise.all([
      prisma.business.findUnique({ where: { id: user.businessId } }),
      prisma.branch.findMany({ where: { businessId: user.businessId } }),
      prisma.shift.findMany({ where: { businessId: user.businessId } }),
      prisma.user.findMany({
        where: { businessId: user.businessId },
        select: {
          id: true, employeeCode: true, name: true, email: true, phone: true,
          role: true, designation: true, salaryMode: true, baseSalary: true,
          advanceDeduction: true, boundDeviceId: true,
        },
        orderBy: { name: "asc" },
      }),
      prisma.holiday.findMany({ where: { businessId: user.businessId }, orderBy: { date: "asc" } }),
    ]);
    return NextResponse.json({ business, branches, shifts, employees, holidays });
  } catch {
    const employees = PREVIEW_USERS.filter((u) => u.businessId === PREVIEW_BUSINESS.id).map((u) => ({
      id: u.id, employeeCode: u.employeeCode, name: u.name, email: u.email, phone: u.phone,
      role: u.role, designation: u.designation, salaryMode: u.salaryMode, baseSalary: u.baseSalary,
      advanceDeduction: u.advanceDeduction, boundDeviceId: u.boundDeviceId,
    }));
    return NextResponse.json({
      business: PREVIEW_BUSINESS,
      branches: [PREVIEW_BRANCH],
      shifts: [PREVIEW_SHIFT],
      employees,
      holidays: [{ id: "hol-1", date: "2027-01-26", name: "Republic Day", isPaid: true }],
    });
  }
}
