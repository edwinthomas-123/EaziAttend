import { prisma } from "./prisma";
import { calculateMonthlySalary } from "./salary-engine";

export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthStr(): string {
  return getTodayDateStr().slice(0, 7);
}

/**
 * Recalculates and persists the bounded MonthlyPayrollSummary row for one employee + month.
 * Keeps PostgreSQL reads/writes tiny on free-tier deployments.
 */
export async function syncEmployeeMonthlyPayroll(
  userId: string,
  month: string = getCurrentMonthStr()
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { shift: true },
  });

  if (!user || !user.businessId) return null;

  const shift = user.shift ?? {
    startTime: "09:30",
    endTime: "18:30",
    graceMinutes: 15,
    halfDayThresholdHours: 4.5,
    overtimeMultiplier: 1.5,
    latePenaltyType: "THREE_LATES_HALF_DAY" as const,
    latePenaltyValue: 0,
    weeklyOffDays: [0],
  };

  const monthStart = `${month}-01`;
  const monthEnd = `${month}-31`;

  const [attendance, approvedLeaves, holidays] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where: {
        userId,
        date: { gte: monthStart, lte: monthEnd },
      },
      select: {
        date: true,
        status: true,
        workedMinutes: true,
        overtimeMinutes: true,
        lateMinutes: true,
      },
    }),
    prisma.leaveRequest.findMany({
      where: {
        userId,
        status: "APPROVED",
        startDate: { lte: monthEnd },
        endDate: { gte: monthStart },
      },
      select: {
        type: true,
        startDate: true,
        endDate: true,
        daysCount: true,
      },
    }),
    prisma.holiday.findMany({
      where: {
        businessId: user.businessId,
        date: { gte: monthStart, lte: monthEnd },
      },
      select: {
        date: true,
        isPaid: true,
      },
    }),
  ]);

  const today = getTodayDateStr();
  const asOfDate = month === today.slice(0, 7) ? today : undefined;

  const result = calculateMonthlySalary({
    month,
    salaryMode: user.salaryMode,
    baseSalary: user.baseSalary,
    advanceDeduction: user.advanceDeduction,
    shift: {
      startTime: shift.startTime,
      endTime: shift.endTime,
      graceMinutes: shift.graceMinutes,
      halfDayThresholdHours: shift.halfDayThresholdHours,
      overtimeMultiplier: shift.overtimeMultiplier,
      latePenaltyType: shift.latePenaltyType,
      latePenaltyValue: shift.latePenaltyValue,
      weeklyOffDays: shift.weeklyOffDays,
    },
    attendance,
    approvedLeaves,
    holidays,
    asOfDate,
  });

  const summary = await prisma.monthlyPayrollSummary.upsert({
    where: {
      userId_month: {
        userId,
        month,
      },
    },
    create: {
      businessId: user.businessId,
      userId,
      month,
      daysInMonth: result.daysInMonth,
      presentDays: result.presentDays,
      halfDays: result.halfDays,
      paidLeaveDays: result.paidLeaveDays,
      unpaidLeaveDays: result.unpaidLeaveDays,
      paidHolidays: result.paidHolidays,
      weeklyOffs: result.weeklyOffs,
      lateCount: result.lateCount,
      totalLateMinutes: result.totalLateMinutes,
      workedMinutes: result.workedMinutes,
      overtimeMinutes: result.overtimeMinutes,
      baseEarned: result.baseEarned,
      overtimePay: result.overtimePay,
      lateDeduction: result.lateDeduction,
      leaveDeduction: result.leaveDeduction,
      advanceDeduction: result.advanceDeduction,
      netPayable: result.netPayable,
    },
    update: {
      daysInMonth: result.daysInMonth,
      presentDays: result.presentDays,
      halfDays: result.halfDays,
      paidLeaveDays: result.paidLeaveDays,
      unpaidLeaveDays: result.unpaidLeaveDays,
      paidHolidays: result.paidHolidays,
      weeklyOffs: result.weeklyOffs,
      lateCount: result.lateCount,
      totalLateMinutes: result.totalLateMinutes,
      workedMinutes: result.workedMinutes,
      overtimeMinutes: result.overtimeMinutes,
      baseEarned: result.baseEarned,
      overtimePay: result.overtimePay,
      lateDeduction: result.lateDeduction,
      leaveDeduction: result.leaveDeduction,
      advanceDeduction: result.advanceDeduction,
      netPayable: result.netPayable,
    },
  });

  return summary;
}
