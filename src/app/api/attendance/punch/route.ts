import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { verifyQrToken } from "@/lib/qr-hmac";
import { checkGeofence } from "@/lib/geofence";
import { evaluateDailyPunch } from "@/lib/salary-engine";
import {
  getTodayDateStr,
  syncEmployeeMonthlyPayroll,
} from "@/lib/payroll-sync";

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.businessId || !user.business) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const action = String(body.action || "") as
      | "PUNCH_IN"
      | "BREAK_START"
      | "BREAK_END"
      | "PUNCH_OUT";
    const qrToken = body.qrToken ? String(body.qrToken) : "";
    const latitude = typeof body.latitude === "number" ? body.latitude : null;
    const longitude = typeof body.longitude === "number" ? body.longitude : null;
    const deviceId = String(body.deviceId || "").trim();
    const selfieDataUrl = body.selfieDataUrl
      ? String(body.selfieDataUrl).slice(0, 120000)
      : null;

    if (!["PUNCH_IN", "BREAK_START", "BREAK_END", "PUNCH_OUT"].includes(action)) {
      return NextResponse.json({ error: "Invalid punch action." }, { status: 400 });
    }

    const today = getTodayDateStr();
    const existing = await prisma.attendanceRecord.findUnique({
      where: { userId_date: { userId: user.id, date: today } },
    });

    // Break actions do not require re-scanning the wall QR
    if (action === "BREAK_START" || action === "BREAK_END") {
      if (!existing || !existing.punchInAt || existing.punchOutAt) {
        return NextResponse.json(
          { error: "You must be punched in to toggle break." },
          { status: 400 }
        );
      }
      const now = new Date();
      if (action === "BREAK_START") {
        if (existing.breakStartAt) {
          return NextResponse.json({ error: "Already on break." }, { status: 400 });
        }
        const updated = await prisma.attendanceRecord.update({
          where: { id: existing.id },
          data: { breakStartAt: now },
        });
        return NextResponse.json({ record: updated });
      } else {
        if (!existing.breakStartAt) {
          return NextResponse.json({ error: "Not currently on break." }, { status: 400 });
        }
        const addedBreakMins = Math.max(
          1,
          Math.round((now.getTime() - existing.breakStartAt.getTime()) / 60000)
        );
        const updated = await prisma.attendanceRecord.update({
          where: { id: existing.id },
          data: {
            breakStartAt: null,
            totalBreakMinutes: existing.totalBreakMinutes + addedBreakMins,
          },
        });
        return NextResponse.json({ record: updated });
      }
    }

    // PUNCH_IN and PUNCH_OUT require anti-proxy verification (QR + GPS + Device)
    if (!qrToken) {
      return NextResponse.json(
        { error: "Please scan the branch QR code to punch." },
        { status: 400 }
      );
    }

    if (!deviceId) {
      return NextResponse.json(
        { error: "Device fingerprint missing. Refresh and try again." },
        { status: 400 }
      );
    }

    // Check device binding
    if (user.boundDeviceId && user.boundDeviceId !== deviceId) {
      return NextResponse.json(
        {
          error:
            "Anti-Proxy Block: This phone is not your bound device. Ask your Owner/Manager to reset your bound device.",
        },
        { status: 403 }
      );
    }

    // Parse branchId from QR first to load branch settings
    let parsedBranchId: string | undefined;
    try {
      const parsed = JSON.parse(qrToken);
      parsedBranchId = parsed.branchId;
    } catch {
      return NextResponse.json({ error: "Invalid QR code." }, { status: 400 });
    }

    const branch = await prisma.branch.findFirst({
      where: { id: parsedBranchId, businessId: user.businessId },
    });

    if (!branch) {
      return NextResponse.json(
        { error: "Branch not found for this QR code." },
        { status: 404 }
      );
    }

    // 1. Verify HMAC QR
    const qrCheck = verifyQrToken({
      tokenString: qrToken,
      expectedBusinessId: user.businessId,
      hmacSecret: user.business.hmacSecret,
      refreshSeconds: branch.qrRefreshSeconds,
      allowStaticQr: branch.allowStaticQr,
    });

    if (!qrCheck.valid) {
      return NextResponse.json({ error: qrCheck.reason }, { status: 400 });
    }

    // 2. Verify GPS Geofence
    if (latitude === null || longitude === null) {
      return NextResponse.json(
        { error: "Location permission is required to verify you are at the shop/office." },
        { status: 400 }
      );
    }

    const fence = checkGeofence({
      userLat: latitude,
      userLng: longitude,
      branchLat: branch.latitude,
      branchLng: branch.longitude,
      radiusMeters: branch.geofenceRadiusMeters,
    });

    if (!fence.withinFence) {
      return NextResponse.json(
        {
          error: `Outside geofence: You are ${fence.distanceMeters}m away from ${branch.name} (allowed: ${fence.allowedRadiusMeters}m).`,
        },
        { status: 403 }
      );
    }

    // 3. Selfie check if required
    if (branch.requireSelfie && action === "PUNCH_IN" && !selfieDataUrl) {
      return NextResponse.json(
        { error: "Selfie proof is required at this branch for Punch-In." },
        { status: 400 }
      );
    }

    // Bind device on first successful scan
    if (!user.boundDeviceId) {
      await prisma.user.update({
        where: { id: user.id },
        data: { boundDeviceId: deviceId, deviceBoundAt: new Date() },
      });
    }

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

    const now = new Date();

    if (action === "PUNCH_IN") {
      if (existing?.punchInAt) {
        return NextResponse.json(
          { error: "You have already punched in today." },
          { status: 400 }
        );
      }

      const evalRes = evaluateDailyPunch({
        punchInAt: now,
        punchOutAt: null,
        totalBreakMinutes: 0,
        shift,
        dateStr: today,
      });

      const record = await prisma.attendanceRecord.create({
        data: {
          businessId: user.businessId,
          branchId: branch.id,
          userId: user.id,
          date: today,
          punchInAt: now,
          lateMinutes: evalRes.lateMinutes,
          status: "PRESENT",
          verificationMethod: qrCheck.mode === "STATIC" ? "STATIC_QR" : "QR_HMAC",
          distanceMeters: fence.distanceMeters,
          deviceId,
          selfieDataUrl,
        },
      });

      await syncEmployeeMonthlyPayroll(user.id, today.slice(0, 7));
      return NextResponse.json({ record, distanceMeters: fence.distanceMeters });
    }

    // PUNCH_OUT
    if (!existing || !existing.punchInAt) {
      return NextResponse.json(
        { error: "No active punch-in found for today." },
        { status: 400 }
      );
    }
    if (existing.punchOutAt) {
      return NextResponse.json(
        { error: "You have already punched out today." },
        { status: 400 }
      );
    }

    let finalBreakMins = existing.totalBreakMinutes;
    if (existing.breakStartAt) {
      finalBreakMins += Math.max(
        1,
        Math.round((now.getTime() - existing.breakStartAt.getTime()) / 60000)
      );
    }

    const evalRes = evaluateDailyPunch({
      punchInAt: existing.punchInAt,
      punchOutAt: now,
      totalBreakMinutes: finalBreakMins,
      shift,
      dateStr: today,
    });

    const record = await prisma.attendanceRecord.update({
      where: { id: existing.id },
      data: {
        punchOutAt: now,
        breakStartAt: null,
        totalBreakMinutes: finalBreakMins,
        workedMinutes: evalRes.workedMinutes,
        overtimeMinutes: evalRes.overtimeMinutes,
        lateMinutes: evalRes.lateMinutes,
        status: evalRes.status,
        distanceMeters: fence.distanceMeters,
      },
    });

    await syncEmployeeMonthlyPayroll(user.id, today.slice(0, 7));
    return NextResponse.json({ record, distanceMeters: fence.distanceMeters });
  } catch (err) {
    console.error("Punch error:", err);
    return NextResponse.json(
      { error: "Failed to record punch." },
      { status: 500 }
    );
  }
}
