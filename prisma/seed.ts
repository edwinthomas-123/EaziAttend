import { PrismaClient } from "@prisma/client";
import crypto from "crypto";
import { calculateMonthlySalary } from "../src/lib/salary-engine";

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function getDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

async function main() {
  console.log("Seeding EaziAttend database...");

  // Clean existing demo data
  await prisma.auditLog.deleteMany();
  await prisma.monthlyPayrollSummary.deleteMany();
  await prisma.leaveRequest.deleteMany();
  await prisma.attendanceRecord.deleteMany();
  await prisma.holiday.deleteMany();
  await prisma.user.deleteMany();
  await prisma.shift.deleteMany();
  await prisma.branch.deleteMany();
  await prisma.business.deleteMany();

  // 1. Super Admin
  await prisma.user.create({
    data: {
      employeeCode: "SA-001",
      name: "EaziBusiness Super Admin",
      email: "superadmin@eaziattend.in",
      phone: "+91 98100 00001",
      passwordHash: hashPassword("Admin@123"),
      role: "SUPER_ADMIN",
      designation: "Platform Administrator",
      salaryMode: "MONTHLY_FIXED",
      baseSalary: 0,
    },
  });

  // 2. Business 1: Sharma Electronics & Appliances
  const biz1 = await prisma.business.create({
    data: {
      name: "Sharma Electronics & Appliances",
      slug: "sharma-electronics",
      phone: "+91 98111 22334",
      address: "B-14, Connaught Place, New Delhi 110001",
      plan: "PRO",
      status: "ACTIVE",
      monthlyFee: 999,
      hmacSecret: crypto.randomBytes(24).toString("hex"),
    },
  });

  const cpBranch = await prisma.branch.create({
    data: {
      businessId: biz1.id,
      name: "Connaught Place Store",
      address: "B-14, Inner Circle, Connaught Place, New Delhi",
      latitude: 28.6315,
      longitude: 77.2167,
      geofenceRadiusMeters: 200,
      qrRefreshSeconds: 30,
      allowStaticQr: true,
      requireSelfie: false,
    },
  });

  const lajpatBranch = await prisma.branch.create({
    data: {
      businessId: biz1.id,
      name: "Lajpat Nagar Warehouse",
      address: "C-42, Central Market, Lajpat Nagar II, New Delhi",
      latitude: 28.5677,
      longitude: 77.2433,
      geofenceRadiusMeters: 250,
      qrRefreshSeconds: 45,
      allowStaticQr: false,
      requireSelfie: true,
    },
  });

  const generalShift = await prisma.shift.create({
    data: {
      businessId: biz1.id,
      name: "Store General Shift",
      startTime: "09:30",
      endTime: "18:30",
      graceMinutes: 15,
      halfDayThresholdHours: 4.5,
      overtimeMultiplier: 1.5,
      latePenaltyType: "THREE_LATES_HALF_DAY",
      latePenaltyValue: 0,
      weeklyOffDays: [0],
    },
  });

  const pwHash = hashPassword("Demo@123");

  const owner = await prisma.user.create({
    data: {
      businessId: biz1.id,
      branchId: cpBranch.id,
      shiftId: generalShift.id,
      employeeCode: "EMP-001",
      name: "Rajesh Sharma",
      email: "owner@sharmaelectronics.in",
      phone: "+91 98111 22334",
      passwordHash: pwHash,
      role: "OWNER",
      designation: "Business Owner",
      salaryMode: "MONTHLY_FIXED",
      baseSalary: 60000,
    },
  });

  const manager = await prisma.user.create({
    data: {
      businessId: biz1.id,
      branchId: cpBranch.id,
      shiftId: generalShift.id,
      employeeCode: "EMP-002",
      name: "Priya Nair",
      email: "manager@sharmaelectronics.in",
      phone: "+91 98111 33445",
      passwordHash: pwHash,
      role: "MANAGER",
      designation: "Store Manager",
      salaryMode: "MONTHLY_FIXED",
      baseSalary: 32000,
    },
  });

  const empAmit = await prisma.user.create({
    data: {
      businessId: biz1.id,
      branchId: cpBranch.id,
      shiftId: generalShift.id,
      employeeCode: "EMP-003",
      name: "Amit Verma",
      email: "amit@sharmaelectronics.in",
      phone: "+91 98111 44556",
      passwordHash: pwHash,
      role: "EMPLOYEE",
      designation: "Senior Sales Executive",
      salaryMode: "MONTHLY_FIXED",
      baseSalary: 24000,
      advanceDeduction: 1500,
    },
  });

  const empSneha = await prisma.user.create({
    data: {
      businessId: biz1.id,
      branchId: cpBranch.id,
      shiftId: generalShift.id,
      employeeCode: "EMP-004",
      name: "Sneha Patel",
      email: "sneha@sharmaelectronics.in",
      phone: "+91 98111 55667",
      passwordHash: pwHash,
      role: "EMPLOYEE",
      designation: "Billing & Accounts",
      salaryMode: "MONTHLY_FIXED",
      baseSalary: 18000,
    },
  });

  const empRamesh = await prisma.user.create({
    data: {
      businessId: biz1.id,
      branchId: lajpatBranch.id,
      shiftId: generalShift.id,
      employeeCode: "EMP-005",
      name: "Ramesh Kumar",
      email: "ramesh@sharmaelectronics.in",
      phone: "+91 98111 66778",
      passwordHash: pwHash,
      role: "EMPLOYEE",
      designation: "Delivery & Logistics",
      salaryMode: "DAILY_WAGE",
      baseSalary: 750,
    },
  });

  const empVikram = await prisma.user.create({
    data: {
      businessId: biz1.id,
      branchId: lajpatBranch.id,
      shiftId: generalShift.id,
      employeeCode: "EMP-006",
      name: "Vikram Singh",
      email: "vikram@sharmaelectronics.in",
      phone: "+91 98111 77889",
      passwordHash: pwHash,
      role: "EMPLOYEE",
      designation: "Technician (Part-Time)",
      salaryMode: "HOURLY_RATE",
      baseSalary: 150,
    },
  });

  // 3. Business 2 for Super Admin multi-tenant view
  const biz2 = await prisma.business.create({
    data: {
      name: "Chaiwala & Co. Cafe",
      slug: "chaiwala-cafe",
      phone: "+91 99200 11223",
      address: "Indiranagar 100ft Rd, Bengaluru",
      plan: "STARTER",
      status: "TRIAL",
      monthlyFee: 499,
      hmacSecret: crypto.randomBytes(24).toString("hex"),
    },
  });

  await prisma.branch.create({
    data: {
      businessId: biz2.id,
      name: "Indiranagar Flagship",
      latitude: 12.9716,
      longitude: 77.5946,
      geofenceRadiusMeters: 120,
    },
  });

  // 4. Holidays for current month
  const now = new Date();
  const currentMonth = getDateStr(now).slice(0, 7);
  const holidayDate = `${currentMonth}-15`;

  await prisma.holiday.create({
    data: {
      businessId: biz1.id,
      date: holidayDate,
      name: "Regional Festival Holiday",
      isPaid: true,
    },
  });

  // 5. Sample Attendance Records for current month up to yesterday
  const staffList = [manager, empAmit, empSneha, empRamesh, empVikram];
  const todayDay = now.getDate();

  for (const staff of staffList) {
    for (let day = 1; day < todayDay; day++) {
      const d = new Date(now.getFullYear(), now.getMonth(), day);
      if (d.getDay() === 0) continue; // Sunday
      const dateStr = getDateStr(d);
      if (dateStr === holidayDate) continue;

      const isLate = staff.id === empAmit.id && day % 4 === 0;
      const isOvertime = staff.id === empVikram.id || (staff.id === empAmit.id && day % 5 === 0);
      const punchIn = new Date(now.getFullYear(), now.getMonth(), day, isLate ? 10 : 9, isLate ? 10 : 32, 0);
      const punchOut = new Date(now.getFullYear(), now.getMonth(), day, isOvertime ? 19 : 18, 35, 0);
      const workedMinutes = isOvertime ? 570 : 530;
      const overtimeMinutes = isOvertime ? 30 : 0;
      const lateMinutes = isLate ? 25 : 0;

      await prisma.attendanceRecord.create({
        data: {
          businessId: biz1.id,
          branchId: staff.branchId,
          userId: staff.id,
          date: dateStr,
          punchInAt: punchIn,
          punchOutAt: punchOut,
          totalBreakMinutes: 30,
          workedMinutes,
          overtimeMinutes,
          lateMinutes,
          status: "PRESENT",
          verificationMethod: "QR_HMAC",
          distanceMeters: 18,
        },
      });
    }
  }

  // 6. Leave Requests
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const tomorrowStr = getDateStr(tomorrow);

  await prisma.leaveRequest.create({
    data: {
      businessId: biz1.id,
      userId: empAmit.id,
      type: "CASUAL",
      startDate: tomorrowStr,
      endDate: tomorrowStr,
      daysCount: 1,
      reason: "Family function in Noida",
      status: "PENDING",
    },
  });

  await prisma.leaveRequest.create({
    data: {
      businessId: biz1.id,
      userId: empSneha.id,
      type: "SICK",
      startDate: tomorrowStr,
      endDate: tomorrowStr,
      daysCount: 1,
      reason: "Fever and doctor consultation",
      status: "PENDING",
    },
  });

  // 7. Audit Log sample
  await prisma.auditLog.create({
    data: {
      businessId: biz1.id,
      actorId: owner.id,
      action: "SALARY_RULE_UPDATE",
      targetType: "SHIFT",
      targetId: generalShift.id,
      oldValue: "graceMinutes: 10",
      newValue: "graceMinutes: 15",
      reason: "Updated store morning grace window to 15 minutes",
    },
  });

  // 8. Sync MonthlyPayrollSummary for all Sharma Electronics staff
  const allBiz1Users = [owner, manager, empAmit, empSneha, empRamesh, empVikram];
  const todayStr = getDateStr(now);
  for (const u of allBiz1Users) {
    const attendance = await prisma.attendanceRecord.findMany({
      where: { userId: u.id, date: { startsWith: currentMonth } },
    });
    const res = calculateMonthlySalary({
      month: currentMonth,
      salaryMode: u.salaryMode,
      baseSalary: u.baseSalary,
      advanceDeduction: u.advanceDeduction,
      shift: {
        startTime: generalShift.startTime,
        endTime: generalShift.endTime,
        graceMinutes: generalShift.graceMinutes,
        halfDayThresholdHours: generalShift.halfDayThresholdHours,
        overtimeMultiplier: generalShift.overtimeMultiplier,
        latePenaltyType: generalShift.latePenaltyType,
        latePenaltyValue: generalShift.latePenaltyValue,
        weeklyOffDays: generalShift.weeklyOffDays,
      },
      attendance,
      approvedLeaves: [],
      holidays: [{ date: holidayDate, isPaid: true }],
      asOfDate: todayStr,
    });

    await prisma.monthlyPayrollSummary.create({
      data: {
        businessId: biz1.id,
        userId: u.id,
        month: currentMonth,
        daysInMonth: res.daysInMonth,
        presentDays: res.presentDays,
        halfDays: res.halfDays,
        paidLeaveDays: res.paidLeaveDays,
        unpaidLeaveDays: res.unpaidLeaveDays,
        paidHolidays: res.paidHolidays,
        weeklyOffs: res.weeklyOffs,
        lateCount: res.lateCount,
        totalLateMinutes: res.totalLateMinutes,
        workedMinutes: res.workedMinutes,
        overtimeMinutes: res.overtimeMinutes,
        baseEarned: res.baseEarned,
        overtimePay: res.overtimePay,
        lateDeduction: res.lateDeduction,
        leaveDeduction: res.leaveDeduction,
        advanceDeduction: res.advanceDeduction,
        netPayable: res.netPayable,
      },
    });
  }

  console.log("Seed complete! Demo login: owner@sharmaelectronics.in / Demo@123");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
