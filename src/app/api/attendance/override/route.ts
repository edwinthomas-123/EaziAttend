import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { evaluateDailyPunch } from "@/lib/salary-engine";
import { syncEmployeeMonthlyPayroll } from "@/lib/payroll-sync";
import type { AttendanceStatus } from "@prisma/client";

export async function POST(req: Request) {
  try {
    const actor = await getCurrentUser();
    if (!actor || !actor.businessId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["OWNER", "MANAGER"].includes(actor.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const targetUserId = String(body.userId || "");
    const date = String(body.date || ""); // YYYY-MM-DD
    const status = String(body.status || "PRESENT") as AttendanceStatus;
    const punchInTime = body.punchInTime ? String(body.punchInTime) : null; // HH:mm
    const punchOutTime = body.punchOutTime ? String(body.punchOutTime) : null; // HH:mm
    const reason = String(body.reason || "").trim();

    if (!targetUserId || !date || !reason) {
      return NextResponse.json(
        { error: "Employee, date, and override reason are required." },
        { status: 400 }
      );
    }

    const targetUser = await prisma.user.findFirst({
      where: { id: targetUserId, businessId: actor.businessId },
      include: { shift: true },
    });

    if (!targetUser) {
      return NextResponse.json({ error: "Employee not found." }, { status: 404 });
    }

    const existing = await prisma.attendanceRecord.findUnique({
      where: { userId_date: { userId: targetUser.id, date } },
    });

    const punchInAt = punchInTime ? new Date(`${date}T${punchInTime}:00`) : null;
    const punchOutAt = punchOutTime ? new Date(`${date}T${punchOutTime}:00`) : null;

    let workedMinutes = 0;
    let overtimeMinutes = 0;
    let lateMinutes = 0;

    if (punchInAt) {
      const shift = targetUser.shift ?? {
        startTime: "09:30",
        endTime: "18:30",
        graceMinutes: 15,
        halfDayThresholdHours: 4.5,
        overtimeMultiplier: 1.5,
        latePenaltyType: "THREE_LATES_HALF_DAY" as const,
        latePenaltyValue: 0,
        weeklyOffDays: [0],
      };
      const evalRes = evaluateDailyPunch({
        punchInAt,
        punchOutAt,
        totalBreakMinutes: existing?.totalBreakMinutes ?? 30,
        shift,
        dateStr: date,
      });
      workedMinutes = evalRes.workedMinutes;
      overtimeMinutes = evalRes.overtimeMinutes;
      lateMinutes = evalRes.lateMinutes;
    }

    const record = await prisma.attendanceRecord.upsert({
      where: { userId_date: { userId: targetUser.id, date } },
      create: {
        businessId: actor.businessId,
        branchId: targetUser.branchId,
        userId: targetUser.id,
        date,
        punchInAt,
        punchOutAt,
        workedMinutes,
        overtimeMinutes,
        lateMinutes,
        status,
        verificationMethod: "MANUAL",
        isManualOverride: true,
        overrideNote: reason,
      },
      update: {
        punchInAt,
        punchOutAt,
        workedMinutes,
        overtimeMinutes,
        lateMinutes,
        status,
        verificationMethod: "MANUAL",
        isManualOverride: true,
        overrideNote: reason,
      },
    });

    await prisma.auditLog.create({
      data: {
        businessId: actor.businessId,
        actorId: actor.id,
        action: "ATTENDANCE_OVERRIDE",
        targetType: "ATTENDANCE",
        targetId: record.id,
        oldValue: existing
          ? `status=${existing.status}, in=${existing.punchInAt?.toISOString() ?? "none"}, out=${existing.punchOutAt?.toISOString() ?? "none"}`
          : "no_record",
        newValue: `status=${status}, in=${punchInTime ?? "none"}, out=${punchOutTime ?? "none"}`,
        reason,
      },
    });

    await syncEmployeeMonthlyPayroll(targetUser.id, date.slice(0, 7));

    return NextResponse.json({ record });
  } catch (err) {
    console.error("Override error:", err);
    return NextResponse.json(
      { error: "Failed to override attendance." },
      { status: 500 }
    );
  }
}
