import { NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import {
  createSessionToken,
  hashPassword,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const businessName = String(body.businessName || "").trim();
    const ownerName = String(body.ownerName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const phone = String(body.phone || "").trim();
    const branchName = String(body.branchName || "Main Branch").trim();
    const latitude = Number(body.latitude) || 28.6139;
    const longitude = Number(body.longitude) || 77.209;

    if (!businessName || !ownerName || !email || password.length < 6) {
      return NextResponse.json(
        { error: "Business name, owner name, email, and 6+ char password are required." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const slugBase = businessName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const slug = `${slugBase || "biz"}-${crypto.randomBytes(2).toString("hex")}`;

    const result = await prisma.$transaction(async (tx) => {
      const business = await tx.business.create({
        data: {
          name: businessName,
          slug,
          phone: phone || null,
          plan: "FREE",
          status: "ACTIVE",
          hmacSecret: crypto.randomBytes(24).toString("hex"),
        },
      });

      const branch = await tx.branch.create({
        data: {
          businessId: business.id,
          name: branchName,
          latitude,
          longitude,
          geofenceRadiusMeters: 150,
          qrRefreshSeconds: 30,
        },
      });

      const shift = await tx.shift.create({
        data: {
          businessId: business.id,
          name: "General Shift",
          startTime: "09:30",
          endTime: "18:30",
          graceMinutes: 15,
          halfDayThresholdHours: 4.5,
          overtimeMultiplier: 1.5,
          latePenaltyType: "THREE_LATES_HALF_DAY",
          weeklyOffDays: [0],
        },
      });

      const owner = await tx.user.create({
        data: {
          businessId: business.id,
          branchId: branch.id,
          shiftId: shift.id,
          employeeCode: "EMP-001",
          name: ownerName,
          email,
          phone: phone || null,
          passwordHash: hashPassword(password),
          role: "OWNER",
          designation: "Owner",
          salaryMode: "MONTHLY_FIXED",
          baseSalary: 0,
        },
      });

      return { business, owner };
    });

    const token = await createSessionToken({
      userId: result.owner.id,
      businessId: result.business.id,
      role: result.owner.role,
      name: result.owner.name,
      email: result.owner.email,
    });

    const res = NextResponse.json(
      {
        user: {
          id: result.owner.id,
          name: result.owner.name,
          email: result.owner.email,
          role: result.owner.role,
          businessId: result.business.id,
        },
      },
      { status: 201 }
    );

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch (err) {
    console.error("Register business error:", err);
    return NextResponse.json(
      { error: "Failed to register business." },
      { status: 500 }
    );
  }
}
