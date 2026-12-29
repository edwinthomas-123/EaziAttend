import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  return NextResponse.json({
    user: {
      id: user.id,
      employeeCode: user.employeeCode,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      designation: user.designation,
      salaryMode: user.salaryMode,
      baseSalary: user.baseSalary,
      advanceDeduction: user.advanceDeduction,
      boundDeviceId: user.boundDeviceId,
      business: user.business
        ? {
            id: user.business.id,
            name: user.business.name,
            slug: user.business.slug,
            plan: user.business.plan,
            status: user.business.status,
          }
        : null,
      branch: user.branch,
      shift: user.shift,
    },
  });
}
