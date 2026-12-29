import { describe, it, expect } from "vitest";
import { calculateMonthlySalary, evaluateDailyPunch } from "../salary-engine";
import {
  generateRotatingQrToken,
  generateStaticQrToken,
  verifyQrToken,
} from "../qr-hmac";
import { calculateHaversineDistanceMeters, checkGeofence } from "../geofence";

describe("QR HMAC Anti-Proxy Tokens", () => {
  const secret = "test-secret-key-123";
  const businessId = "biz_1";
  const branchId = "br_1";

  it("verifies a valid rotating QR token within the same bucket", () => {
    const now = 1_700_000_000_000;
    const { tokenString } = generateRotatingQrToken({
      businessId,
      branchId,
      hmacSecret: secret,
      refreshSeconds: 30,
      nowMs: now,
    });

    const result = verifyQrToken({
      tokenString,
      expectedBusinessId: businessId,
      hmacSecret: secret,
      refreshSeconds: 30,
      nowMs: now + 5000,
    });

    expect(result.valid).toBe(true);
    expect(result.mode).toBe("ROTATING");
    expect(result.branchId).toBe(branchId);
  });

  it("rejects an expired rotating QR token", () => {
    const now = 1_700_000_000_000;
    const { tokenString } = generateRotatingQrToken({
      businessId,
      branchId,
      hmacSecret: secret,
      refreshSeconds: 30,
      nowMs: now,
    });

    const result = verifyQrToken({
      tokenString,
      expectedBusinessId: businessId,
      hmacSecret: secret,
      refreshSeconds: 30,
      nowMs: now + 90_000, // 3 buckets later
    });

    expect(result.valid).toBe(false);
    expect(result.reason).toContain("expired");
  });

  it("rejects a tampered signature", () => {
    const { tokenString } = generateRotatingQrToken({
      businessId,
      branchId,
      hmacSecret: secret,
    });
    const parsed = JSON.parse(tokenString);
    parsed.sig = "000000000000000000000000";

    const result = verifyQrToken({
      tokenString: JSON.stringify(parsed),
      expectedBusinessId: businessId,
      hmacSecret: secret,
    });

    expect(result.valid).toBe(false);
  });

  it("verifies static QR only when allowStaticQr is enabled", () => {
    const tokenString = generateStaticQrToken({
      businessId,
      branchId,
      hmacSecret: secret,
    });

    const denied = verifyQrToken({
      tokenString,
      expectedBusinessId: businessId,
      hmacSecret: secret,
      allowStaticQr: false,
    });
    expect(denied.valid).toBe(false);

    const allowed = verifyQrToken({
      tokenString,
      expectedBusinessId: businessId,
      hmacSecret: secret,
      allowStaticQr: true,
    });
    expect(allowed.valid).toBe(true);
    expect(allowed.mode).toBe("STATIC");
  });
});

describe("Haversine Geofencing", () => {
  it("computes accurate distance and enforces radius", () => {
    const shopLat = 28.6139;
    const shopLng = 77.209;

    // ~50m away
    const near = checkGeofence({
      userLat: 28.6143,
      userLng: 77.2092,
      branchLat: shopLat,
      branchLng: shopLng,
      radiusMeters: 150,
    });
    expect(near.withinFence).toBe(true);
    expect(near.distanceMeters).toBeLessThan(100);

    // ~1.1km away
    const far = checkGeofence({
      userLat: 28.624,
      userLng: 77.209,
      branchLat: shopLat,
      branchLng: shopLng,
      radiusMeters: 150,
    });
    expect(far.withinFence).toBe(false);
    expect(calculateHaversineDistanceMeters(shopLat, shopLng, 28.624, 77.209)).toBeGreaterThan(1000);
  });
});

describe("Automatic Salary Calculation Engine", () => {
  const defaultShift = {
    startTime: "09:30",
    endTime: "18:30", // 9 hours
    graceMinutes: 15,
    halfDayThresholdHours: 4.5,
    overtimeMultiplier: 1.5,
    latePenaltyType: "THREE_LATES_HALF_DAY" as const,
    latePenaltyValue: 0,
    weeklyOffDays: [0], // Sunday
  };

  it("evaluates daily punch late minutes, half day, and overtime", () => {
    const punchIn = new Date(2026, 2, 2, 10, 0, 0); // 30 mins after 9:30 -> 15 mins late after 15m grace
    const punchOut = new Date(2026, 2, 2, 20, 30, 0); // 10.5h gross - 30m break = 10h worked -> 1h OT
    const res = evaluateDailyPunch({
      punchInAt: punchIn,
      punchOutAt: punchOut,
      totalBreakMinutes: 30,
      shift: defaultShift,
      dateStr: "2026-03-02",
    });

    expect(res.lateMinutes).toBe(15);
    expect(res.workedMinutes).toBe(600);
    expect(res.overtimeMinutes).toBe(60);
    expect(res.status).toBe("PRESENT");
  });

  it("calculates MONTHLY_FIXED salary with 3-lates half-day penalty, overtime, and advance", () => {
    // April 2026 has 30 days. Base 30,000 => 1000/day, 1000/9 = 111.11/hr
    const result = calculateMonthlySalary({
      month: "2026-04",
      salaryMode: "MONTHLY_FIXED",
      baseSalary: 30000,
      advanceDeduction: 2000,
      shift: defaultShift,
      attendance: [
        { date: "2026-04-01", status: "PRESENT", workedMinutes: 540, overtimeMinutes: 0, lateMinutes: 10 },
        { date: "2026-04-02", status: "PRESENT", workedMinutes: 540, overtimeMinutes: 0, lateMinutes: 12 },
        { date: "2026-04-03", status: "PRESENT", workedMinutes: 600, overtimeMinutes: 60, lateMinutes: 5 },
      ],
      approvedLeaves: [
        { type: "PAID", startDate: "2026-04-04", endDate: "2026-04-04", daysCount: 1 },
        { type: "UNPAID", startDate: "2026-04-06", endDate: "2026-04-06", daysCount: 1 },
      ],
      holidays: [{ date: "2026-04-14", isPaid: true }],
      asOfDate: "2026-04-15",
    });

    // 3 present + 1 paid leave + 1 holiday + 2 Sundays (Apr 5, Apr 12) = 7 payable days => 7000
    expect(result.presentDays).toBe(3);
    expect(result.paidLeaveDays).toBe(1);
    expect(result.unpaidLeaveDays).toBe(1);
    expect(result.paidHolidays).toBe(1);
    expect(result.weeklyOffs).toBe(2);
    expect(result.baseEarned).toBe(7000);
    // 3 lates => 1 half day deduction = 500
    expect(result.lateDeduction).toBe(500);
    // 1h OT * (1000/9) * 1.5 = 166.67
    expect(result.overtimePay).toBeCloseTo(166.67, 1);
    expect(result.netPayable).toBeCloseTo(7000 + 166.67 - 500 - 2000, 1);
  });

  it("calculates DAILY_WAGE and HOURLY_RATE modes accurately", () => {
    const daily = calculateMonthlySalary({
      month: "2026-04",
      salaryMode: "DAILY_WAGE",
      baseSalary: 600,
      advanceDeduction: 0,
      shift: defaultShift,
      attendance: [
        { date: "2026-04-01", status: "PRESENT", workedMinutes: 540, overtimeMinutes: 0, lateMinutes: 0 },
        { date: "2026-04-02", status: "HALF_DAY", workedMinutes: 240, overtimeMinutes: 0, lateMinutes: 0 },
      ],
      approvedLeaves: [],
      holidays: [],
      asOfDate: "2026-04-06",
    });
    // 1.5 days * 600 = 900 (Sunday Apr 5 not paid for daily wage)
    expect(daily.baseEarned).toBe(900);

    const hourly = calculateMonthlySalary({
      month: "2026-04",
      salaryMode: "HOURLY_RATE",
      baseSalary: 120,
      advanceDeduction: 0,
      shift: defaultShift,
      attendance: [
        { date: "2026-04-01", status: "PRESENT", workedMinutes: 300, overtimeMinutes: 0, lateMinutes: 0 },
      ],
      approvedLeaves: [],
      holidays: [],
      asOfDate: "2026-04-02",
    });
    // 5 hours * 120 = 600
    expect(hourly.baseEarned).toBe(600);
  });
});
