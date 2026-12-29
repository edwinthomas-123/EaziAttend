import type {
  AttendanceStatus,
  LatePenaltyType,
  LeaveType,
  SalaryMode,
} from "@prisma/client";

export interface ShiftRuleInput {
  startTime: string; // "09:30"
  endTime: string; // "18:30"
  graceMinutes: number;
  halfDayThresholdHours: number;
  overtimeMultiplier: number;
  latePenaltyType: LatePenaltyType;
  latePenaltyValue: number;
  weeklyOffDays: number[]; // 0=Sun..6=Sat
}

export interface AttendanceDayInput {
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  workedMinutes: number;
  overtimeMinutes: number;
  lateMinutes: number;
}

export interface ApprovedLeaveInput {
  type: LeaveType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  daysCount: number;
}

export interface HolidayInput {
  date: string; // YYYY-MM-DD
  isPaid: boolean;
}

export interface SalaryCalculationInput {
  month: string; // YYYY-MM
  salaryMode: SalaryMode;
  baseSalary: number;
  advanceDeduction: number;
  shift: ShiftRuleInput;
  attendance: AttendanceDayInput[];
  approvedLeaves: ApprovedLeaveInput[];
  holidays: HolidayInput[];
  asOfDate?: string; // YYYY-MM-DD, defaults to end of month
}

export interface SalaryCalculationResult {
  month: string;
  daysInMonth: number;
  presentDays: number;
  halfDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  paidHolidays: number;
  weeklyOffs: number;
  lateCount: number;
  totalLateMinutes: number;
  workedMinutes: number;
  overtimeMinutes: number;
  dailyRate: number;
  hourlyRate: number;
  baseEarned: number;
  overtimePay: number;
  lateDeduction: number;
  leaveDeduction: number;
  advanceDeduction: number;
  netPayable: number;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr) || 0;
  const m = Number(mStr) || 0;
  return h * 60 + m;
}

export function getShiftDurationMinutes(startTime: string, endTime: string): number {
  const start = parseTimeToMinutes(startTime);
  let end = parseTimeToMinutes(endTime);
  if (end <= start) end += 24 * 60; // overnight shift
  return Math.max(60, end - start);
}

export function getDaysInMonth(month: string): number {
  const [yStr, mStr] = month.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  return new Date(y, m, 0).getDate();
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function formatDuration(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hrs}h ${String(mins).padStart(2, "0")}m`;
}

/**
 * Computes late minutes, overtime minutes, and attendance status for a single day's punch.
 */
export function evaluateDailyPunch(params: {
  punchInAt: Date;
  punchOutAt: Date | null;
  totalBreakMinutes: number;
  shift: ShiftRuleInput;
  dateStr: string; // YYYY-MM-DD in local/IST
}): {
  lateMinutes: number;
  workedMinutes: number;
  overtimeMinutes: number;
  status: AttendanceStatus;
} {
  const shiftStartMins = parseTimeToMinutes(params.shift.startTime);
  const shiftDurationMins = getShiftDurationMinutes(
    params.shift.startTime,
    params.shift.endTime
  );

  // Extract HH:mm in IST (+05:30) or local
  const punchInTotalMins =
    params.punchInAt.getHours() * 60 + params.punchInAt.getMinutes();
  const rawLate = punchInTotalMins - (shiftStartMins + params.shift.graceMinutes);
  const lateMinutes = rawLate > 0 ? rawLate : 0;

  if (!params.punchOutAt) {
    return {
      lateMinutes,
      workedMinutes: 0,
      overtimeMinutes: 0,
      status: "PRESENT",
    };
  }

  const grossMinutes = Math.max(
    0,
    Math.floor((params.punchOutAt.getTime() - params.punchInAt.getTime()) / 60000)
  );
  const workedMinutes = Math.max(0, grossMinutes - params.totalBreakMinutes);
  const overtimeMinutes = Math.max(0, workedMinutes - shiftDurationMins);
  const halfDayMinutes = Math.round(params.shift.halfDayThresholdHours * 60);

  const status: AttendanceStatus =
    workedMinutes < halfDayMinutes ? "HALF_DAY" : "PRESENT";

  return {
    lateMinutes,
    workedMinutes,
    overtimeMinutes,
    status,
  };
}

/**
 * Calculates exact earned salary for an employee for a given month.
 */
export function calculateMonthlySalary(
  input: SalaryCalculationInput
): SalaryCalculationResult {
  const daysInMonth = getDaysInMonth(input.month);
  const shiftDurationMins = getShiftDurationMinutes(
    input.shift.startTime,
    input.shift.endTime
  );
  const shiftHours = shiftDurationMins / 60;

  const attendanceMap = new Map<string, AttendanceDayInput>();
  for (const rec of input.attendance) {
    attendanceMap.set(rec.date, rec);
  }

  const holidayMap = new Map<string, HolidayInput>();
  for (const h of input.holidays) {
    holidayMap.set(h.date, h);
  }

  // Build leave map per date
  const leaveMap = new Map<string, LeaveType>();
  for (const lv of input.approvedLeaves) {
    const start = new Date(`${lv.startDate}T00:00:00`);
    const end = new Date(`${lv.endDate}T00:00:00`);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(d.getDate()).padStart(2, "0")}`;
      if (iso.startsWith(input.month)) {
        leaveMap.set(iso, lv.type);
      }
    }
  }

  const cutoffDate = input.asOfDate ?? `${input.month}-${String(daysInMonth).padStart(2, "0")}`;

  let presentDays = 0;
  let halfDays = 0;
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let paidHolidays = 0;
  let weeklyOffs = 0;
  let lateCount = 0;
  let totalLateMinutes = 0;
  let workedMinutes = 0;
  let overtimeMinutes = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${input.month}-${String(day).padStart(2, "0")}`;
    const rec = attendanceMap.get(dateStr);

    if (rec) {
      workedMinutes += rec.workedMinutes;
      overtimeMinutes += rec.overtimeMinutes;
      if (rec.lateMinutes > 0) {
        lateCount += 1;
        totalLateMinutes += rec.lateMinutes;
      }

      if (rec.status === "PRESENT") {
        presentDays += 1;
      } else if (rec.status === "HALF_DAY") {
        halfDays += 1;
      } else if (rec.status === "ON_LEAVE") {
        const lt = leaveMap.get(dateStr);
        if (lt === "UNPAID") unpaidLeaveDays += 1;
        else paidLeaveDays += 1;
      } else if (rec.status === "HOLIDAY") {
        paidHolidays += 1;
      } else if (rec.status === "WEEKLY_OFF") {
        weeklyOffs += 1;
      }
      continue;
    }

    // Only count leaves, holidays, and weekly offs up to cutoffDate (for live MTD)
    if (dateStr > cutoffDate) continue;

    const leaveType = leaveMap.get(dateStr);
    if (leaveType) {
      if (leaveType === "UNPAID") {
        unpaidLeaveDays += 1;
      } else if (leaveType === "HALF_DAY") {
        paidLeaveDays += 0.5;
        unpaidLeaveDays += 0.5;
      } else {
        paidLeaveDays += 1;
      }
      continue;
    }

    const holiday = holidayMap.get(dateStr);
    if (holiday && holiday.isPaid) {
      paidHolidays += 1;
      continue;
    }

    const dow = new Date(`${dateStr}T00:00:00`).getDay();
    if (input.shift.weeklyOffDays.includes(dow)) {
      weeklyOffs += 1;
    }
  }

  let dailyRate = 0;
  let hourlyRate = 0;
  let baseEarned = 0;

  if (input.salaryMode === "MONTHLY_FIXED") {
    dailyRate = input.baseSalary / daysInMonth;
    hourlyRate = dailyRate / shiftHours;
    const payableDays =
      presentDays + halfDays * 0.5 + paidLeaveDays + paidHolidays + weeklyOffs;
    baseEarned = round2(payableDays * dailyRate);
  } else if (input.salaryMode === "DAILY_WAGE") {
    dailyRate = input.baseSalary;
    hourlyRate = dailyRate / shiftHours;
    const payableDays = presentDays + halfDays * 0.5 + paidLeaveDays + paidHolidays;
    baseEarned = round2(payableDays * dailyRate);
  } else {
    // HOURLY_RATE
    hourlyRate = input.baseSalary;
    dailyRate = hourlyRate * shiftHours;
    baseEarned = round2(
      (workedMinutes / 60) * hourlyRate + (paidLeaveDays + paidHolidays) * dailyRate
    );
  }

  const overtimePay = round2(
    (overtimeMinutes / 60) * hourlyRate * input.shift.overtimeMultiplier
  );

  let lateDeduction = 0;
  if (input.shift.latePenaltyType === "FLAT_PER_LATE") {
    lateDeduction = round2(lateCount * input.shift.latePenaltyValue);
  } else if (input.shift.latePenaltyType === "PER_MINUTE") {
    lateDeduction = round2(totalLateMinutes * input.shift.latePenaltyValue);
  } else if (input.shift.latePenaltyType === "THREE_LATES_HALF_DAY") {
    lateDeduction = round2(Math.floor(lateCount / 3) * (dailyRate * 0.5));
  }

  const leaveDeduction = round2(unpaidLeaveDays * dailyRate);
  const advanceDeduction = round2(Math.max(0, input.advanceDeduction));
  const netPayable = Math.max(
    0,
    round2(baseEarned + overtimePay - lateDeduction - advanceDeduction)
  );

  return {
    month: input.month,
    daysInMonth,
    presentDays,
    halfDays,
    paidLeaveDays,
    unpaidLeaveDays,
    paidHolidays,
    weeklyOffs,
    lateCount,
    totalLateMinutes,
    workedMinutes,
    overtimeMinutes,
    dailyRate: round2(dailyRate),
    hourlyRate: round2(hourlyRate),
    baseEarned,
    overtimePay,
    lateDeduction,
    leaveDeduction,
    advanceDeduction,
    netPayable,
  };
}
