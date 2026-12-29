import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from "@/lib/auth";
import { findPreviewUserByEmail } from "@/lib/previewStore";

function shouldUseSecureCookie(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto === "https";
  return req.url.startsWith("https://") && !req.url.includes("localhost");
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    let userRecord: {
      id: string;
      name: string;
      email: string;
      role: "SUPER_ADMIN" | "OWNER" | "MANAGER" | "EMPLOYEE";
      businessId: string | null;
      isActive: boolean;
      businessStatus?: string;
    } | null = null;

    try {
      const dbUser = await prisma.user.findUnique({
        where: { email },
        include: { business: true },
      });
      if (!dbUser || !verifyPassword(password, dbUser.passwordHash)) {
        return NextResponse.json(
          { error: "Invalid email or password." },
          { status: 401 }
        );
      }
      userRecord = {
        id: dbUser.id,
        name: dbUser.name,
        email: dbUser.email,
        role: dbUser.role,
        businessId: dbUser.businessId,
        isActive: dbUser.isActive,
        businessStatus: dbUser.business?.status,
      };
    } catch {
      // Local preview fallback when PostgreSQL (port 5432) is not running
      const previewUser = findPreviewUserByEmail(email);
      if (!previewUser || previewUser.passwordPlain !== password) {
        return NextResponse.json(
          { error: "Invalid email or password. Use the demo account buttons below." },
          { status: 401 }
        );
      }
      userRecord = {
        id: previewUser.id,
        name: previewUser.name,
        email: previewUser.email,
        role: previewUser.role,
        businessId: previewUser.businessId,
        isActive: previewUser.isActive,
      };
    }

    if (!userRecord.isActive) {
      return NextResponse.json(
        { error: "Your account has been deactivated. Contact your admin." },
        { status: 403 }
      );
    }

    if (userRecord.businessStatus === "SUSPENDED") {
      return NextResponse.json(
        { error: "This business workspace is suspended. Contact EaziBusiness support." },
        { status: 403 }
      );
    }

    const token = await createSessionToken({
      userId: userRecord.id,
      businessId: userRecord.businessId,
      role: userRecord.role,
      name: userRecord.name,
      email: userRecord.email,
    });

    const res = NextResponse.json({
      user: {
        id: userRecord.id,
        name: userRecord.name,
        email: userRecord.email,
        role: userRecord.role,
        businessId: userRecord.businessId,
      },
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureCookie(req),
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Unable to sign in right now." },
      { status: 500 }
    );
  }
}
