import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { syncEmployeeMonthlyPayroll } from "@/lib/payroll-sync";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await getCurrentUser();
    if (!actor || !actor.businessId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["OWNER", "MANAGER"].includes(actor.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await context.params;
    const body = await req.json();
    const decision = String(body.decision || "") as "APPROVED" | "REJECTED";
    const comment = body.comment ? String(body.comment).trim() : null;

    if (!["APPROVED", "REJECTED"].includes(decision)) {
      return NextResponse.json({ error: "Invalid decision." }, { status: 400 });
    }

    const leave = await prisma.leaveRequest.findFirst({
      where: { id, businessId: actor.businessId },
    });

    if (!leave) {
      return NextResponse.json(
        { error: "Leave request not found." },
        { status: 404 }
      );
    }

    const updated = await prisma.leaveRequest.update({
      where: { id: leave.id },
      data: {
        status: decision,
        reviewedById: actor.id,
        reviewComment: comment,
        reviewedAt: new Date(),
      },
    });

    await prisma.auditLog.create({
      data: {
        businessId: actor.businessId,
        actorId: actor.id,
        action: "LEAVE_REVIEW",
        targetType: "LEAVE",
        targetId: leave.id,
        oldValue: leave.status,
        newValue: decision,
        reason: comment || `${decision} by ${actor.name}`,
      },
    });

    await syncEmployeeMonthlyPayroll(leave.userId, leave.startDate.slice(0, 7));

    return NextResponse.json({ leave: updated });
  } catch (err) {
    console.error("Leave review error:", err);
    return NextResponse.json(
      { error: "Failed to review leave request." },
      { status: 500 }
    );
  }
}
