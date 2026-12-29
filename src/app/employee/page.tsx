"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BrandShell } from "@/components/BrandShell";
import { QrScannerModal } from "@/components/QrScannerModal";
import {
  buildWhatsAppPayslipText,
  downloadPayslipPDF,
  type PayslipExportData,
} from "@/lib/export";
import {
  Calendar,
  Coffee,
  Download,
  FileText,
  IndianRupee,
  LogOut,
  QrCode,
  Share2,
} from "lucide-react";

interface UserInfo {
  id: string;
  employeeCode: string;
  name: string;
  role: string;
  designation: string;
  salaryMode: string;
  baseSalary: number;
  advanceDeduction: number;
  business: { id: string; name: string } | null;
  branch: { id: string; name: string; requireSelfie: boolean } | null;
  shift: { startTime: string; endTime: string } | null;
}

interface AttendanceRec {
  id: string;
  date: string;
  punchInAt: string | null;
  punchOutAt: string | null;
  breakStartAt: string | null;
  totalBreakMinutes: number;
  workedMinutes: number;
  lateMinutes: number;
  status: string;
}

interface PayrollSummary {
  month: string;
  presentDays: number;
  halfDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  paidHolidays: number;
  weeklyOffs: number;
  lateCount: number;
  workedMinutes: number;
  overtimeMinutes: number;
  baseEarned: number;
  overtimePay: number;
  lateDeduction: number;
  leaveDeduction: number;
  advanceDeduction: number;
  netPayable: number;
}

interface LeaveReq {
  id: string;
  type: string;
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string;
  status: string;
}

function inr(n: number) {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

export default function EmployeePage() {
  const [tab, setTab] = useState<"PUNCH" | "SALARY" | "LEAVES" | "LOGS">("PUNCH");
  const [user, setUser] = useState<UserInfo | null>(null);
  const [todayRecord, setTodayRecord] = useState<AttendanceRec | null>(null);
  const [records, setRecords] = useState<AttendanceRec[]>([]);
  const [payroll, setPayroll] = useState<PayrollSummary | null>(null);
  const [leaves, setLeaves] = useState<LeaveReq[]>([]);
  const [scannerAction, setScannerAction] = useState<"PUNCH_IN" | "PUNCH_OUT" | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const [leaveType, setLeaveType] = useState("CASUAL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [leaveReason, setLeaveReason] = useState("");
  const [submittingLeave, setSubmittingLeave] = useState(false);

  const loadData = useCallback(async () => {
    const [meRes, attRes, payRes, lvRes] = await Promise.all([
      fetch("/api/auth/me"),
      fetch("/api/attendance/records?mine=true"),
      fetch("/api/payroll?mine=true&recalculate=true"),
      fetch("/api/leaves?mine=true"),
    ]);

    if (meRes.ok) setUser((await meRes.json()).user);
    if (attRes.ok) {
      const att = await attRes.json();
      setTodayRecord(att.todayRecord);
      setRecords(att.records || []);
    }
    if (payRes.ok) setPayroll((await payRes.json()).summaries?.[0] ?? null);
    if (lvRes.ok) setLeaves((await lvRes.json()).leaves || []);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!todayRecord?.punchInAt || todayRecord.punchOutAt) {
      setElapsedSeconds(
        todayRecord?.workedMinutes ? todayRecord.workedMinutes * 60 : 0
      );
      return;
    }
    const update = () => {
      const start = new Date(todayRecord.punchInAt!).getTime();
      const now = todayRecord.breakStartAt
        ? new Date(todayRecord.breakStartAt).getTime()
        : Date.now();
      const breakMs = todayRecord.totalBreakMinutes * 60000;
      setElapsedSeconds(Math.max(0, Math.floor((now - start - breakMs) / 1000)));
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [todayRecord]);

  async function toggleBreak() {
    const action = todayRecord?.breakStartAt ? "BREAK_END" : "BREAK_START";
    const res = await fetch("/api/attendance/punch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      setToast(action === "BREAK_START" ? "Break started" : "Break ended");
      await loadData();
    }
  }

  async function handleLeaveSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingLeave(true);
    const res = await fetch("/api/leaves", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: leaveType,
        startDate,
        endDate: leaveType === "HALF_DAY" ? startDate : endDate || startDate,
        reason: leaveReason,
      }),
    });
    setSubmittingLeave(false);
    if (res.ok) {
      setLeaveReason("");
      setToast("Leave request sent");
      await loadData();
    }
  }

  function buildPayslipData(): PayslipExportData | null {
    if (!user || !payroll) return null;
    return {
      businessName: user.business?.name || "EaziAttend",
      branchName: user.branch?.name || "Main Branch",
      employeeName: user.name,
      employeeCode: user.employeeCode,
      designation: user.designation,
      salaryMode: user.salaryMode,
      baseSalary: user.baseSalary,
      month: payroll.month,
      presentDays: payroll.presentDays,
      halfDays: payroll.halfDays,
      paidLeaveDays: payroll.paidLeaveDays,
      unpaidLeaveDays: payroll.unpaidLeaveDays,
      paidHolidays: payroll.paidHolidays,
      weeklyOffs: payroll.weeklyOffs,
      lateCount: payroll.lateCount,
      workedMinutes: payroll.workedMinutes,
      overtimeMinutes: payroll.overtimeMinutes,
      baseEarned: payroll.baseEarned,
      overtimePay: payroll.overtimePay,
      lateDeduction: payroll.lateDeduction,
      leaveDeduction: payroll.leaveDeduction,
      advanceDeduction: payroll.advanceDeduction,
      netPayable: payroll.netPayable,
    };
  }

  const timerH = String(Math.floor(elapsedSeconds / 3600)).padStart(2, "0");
  const timerM = String(Math.floor((elapsedSeconds % 3600) / 60)).padStart(2, "0");
  const timerS = String(elapsedSeconds % 60).padStart(2, "0");

  const isWorking = Boolean(todayRecord?.punchInAt && !todayRecord?.punchOutAt);
  const isOnBreak = Boolean(todayRecord?.breakStartAt);
  const isCheckedOut = Boolean(todayRecord?.punchOutAt);

  return (
    <BrandShell
      user={
        user
          ? {
              name: user.name,
              role: user.role,
              employeeCode: user.employeeCode,
              businessName: user.business?.name,
            }
          : null
      }
      activePath="/employee"
    >
      <div className="mx-auto max-w-md pb-20">
        {toast && (
          <div className="mb-4 flex items-center justify-between rounded-xl bg-[#dbeafe] px-4 py-2 text-xs font-semibold text-[#1e40af]">
            <span>{toast}</span>
            <button onClick={() => setToast(null)}>✕</button>
          </div>
        )}

        {tab === "PUNCH" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6 text-center">
              <div className="flex items-center justify-between text-xs text-[#64748b]">
                <span>{user?.branch?.name || "Main Branch"}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-semibold ${
                    isCheckedOut
                      ? "bg-[#f1f5f9] text-[#475569]"
                      : isOnBreak
                      ? "bg-[#fff7ed] text-[#c2410c]"
                      : isWorking
                      ? "bg-[#dbeafe] text-[#1e40af]"
                      : "bg-[#f1f5f9] text-[#64748b]"
                  }`}
                >
                  {isCheckedOut
                    ? "Done Today"
                    : isOnBreak
                    ? "On Break"
                    : isWorking
                    ? "Working"
                    : "Not Punched In"}
                </span>
              </div>

              <div className="my-8">
                <div className="font-mono-num text-5xl font-bold tracking-tight text-[#0f172a]">
                  {timerH}:{timerM}:{timerS}
                </div>
                <div className="font-mono-num mt-2 text-xs text-[#64748b]">
                  Shift {user?.shift?.startTime || "09:30"} – {user?.shift?.endTime || "18:30"}
                </div>
              </div>

              {!todayRecord?.punchInAt && (
                <button
                  onClick={() => setScannerAction("PUNCH_IN")}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1d4ed8] py-3.5 text-sm font-semibold text-white transition hover:bg-[#2563eb]"
                >
                  <QrCode className="h-4 w-4" />
                  Punch In (Scan QR)
                </button>
              )}

              {isWorking && (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={toggleBreak}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-3 text-xs font-semibold ${
                      isOnBreak
                        ? "border-[#c2410c] bg-[#fff7ed] text-[#c2410c]"
                        : "border-[#cbd5e1] bg-white text-[#475569] hover:bg-[#f1f5f9]"
                    }`}
                  >
                    <Coffee className="h-4 w-4" />
                    {isOnBreak ? "End Break" : "Break"}
                  </button>
                  <button
                    onClick={() => setScannerAction("PUNCH_OUT")}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1e293b] py-3 text-xs font-semibold text-white hover:bg-[#0f172a]"
                  >
                    <LogOut className="h-4 w-4" />
                    Punch Out
                  </button>
                </div>
              )}

              {isCheckedOut && (
                <p className="rounded-xl bg-[#f1f5f9] py-2.5 text-xs text-[#475569]">
                  Shift completed for today.
                </p>
              )}
            </div>

            {payroll && (
              <button
                onClick={() => setTab("SALARY")}
                className="flex w-full items-center justify-between rounded-2xl border border-[#e2e8f0] bg-white px-5 py-4 text-left transition hover:border-[#1d4ed8]"
              >
                <div>
                  <div className="text-xs text-[#64748b]">
                    Earned This Month ({payroll.month})
                  </div>
                  <div className="font-mono-num text-xl font-bold text-[#1d4ed8]">
                    {inr(payroll.netPayable)}
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#1d4ed8]">
                  Payslip →
                </span>
              </button>
            )}
          </div>
        )}

        {tab === "SALARY" && payroll && (
          <div className="rounded-2xl border border-[#e2e8f0] bg-white p-6">
            <div className="text-xs text-[#64748b]">
              Net Payable ({payroll.month})
            </div>
            <div className="font-mono-num mt-1 text-3xl font-bold text-[#1d4ed8]">
              {inr(payroll.netPayable)}
            </div>

            <div className="my-5 space-y-2.5 border-y border-[#e2e8f0] py-4 text-xs">
              <div className="flex justify-between">
                <span className="text-[#475569]">
                  Base Earned ({payroll.presentDays}d present, {payroll.paidLeaveDays}d leave)
                </span>
                <span className="font-mono-num font-semibold">{inr(payroll.baseEarned)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">Overtime Pay</span>
                <span className="font-mono-num font-semibold text-[#1d4ed8]">
                  + {inr(payroll.overtimePay)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">Late Deduction ({payroll.lateCount} lates)</span>
                <span className="font-mono-num font-semibold text-[#dc2626]">
                  - {inr(payroll.lateDeduction)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">Advance Deduction</span>
                <span className="font-mono-num font-semibold text-[#dc2626]">
                  - {inr(payroll.advanceDeduction)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => {
                  const d = buildPayslipData();
                  if (d) downloadPayslipPDF(d);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1d4ed8] py-2.5 text-xs font-semibold text-white hover:bg-[#2563eb]"
              >
                <Download className="h-4 w-4" /> Download PDF
              </button>
              <button
                onClick={() => {
                  const d = buildPayslipData();
                  if (d) {
                    window.open(
                      `https://wa.me/?text=${encodeURIComponent(
                        buildWhatsAppPayslipText(d)
                      )}`,
                      "_blank"
                    );
                  }
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#cbd5e1] py-2.5 text-xs font-semibold text-[#0f172a] hover:bg-[#f1f5f9]"
              >
                <Share2 className="h-4 w-4" /> WhatsApp
              </button>
            </div>
          </div>
        )}

        {tab === "LEAVES" && (
          <div className="space-y-4">
            <form
              onSubmit={handleLeaveSubmit}
              className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-5"
            >
              <h2 className="font-heading text-sm font-bold text-[#0f172a]">
                Request Leave
              </h2>
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value)}
                  className="rounded-xl border border-[#cbd5e1] px-3 py-2 text-xs"
                >
                  <option value="CASUAL">Casual</option>
                  <option value="SICK">Sick</option>
                  <option value="PAID">Paid</option>
                  <option value="HALF_DAY">Half Day</option>
                  <option value="UNPAID">Unpaid</option>
                </select>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="rounded-xl border border-[#cbd5e1] px-3 py-2 text-xs"
                />
              </div>
              {leaveType !== "HALF_DAY" && (
                <input
                  type="date"
                  value={endDate || startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-[#cbd5e1] px-3 py-2 text-xs"
                />
              )}
              <input
                type="text"
                required
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="Reason"
                className="w-full rounded-xl border border-[#cbd5e1] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={submittingLeave}
                className="w-full rounded-xl bg-[#1d4ed8] py-2.5 text-xs font-semibold text-white hover:bg-[#2563eb]"
              >
                {submittingLeave ? "Sending..." : "Submit Request"}
              </button>
            </form>

            <div className="divide-y divide-[#e2e8f0] rounded-2xl border border-[#e2e8f0] bg-white">
              {leaves.map((lv) => (
                <div key={lv.id} className="flex items-center justify-between p-4 text-xs">
                  <div>
                    <div className="font-semibold text-[#0f172a]">
                      {lv.type.replace("_", " ")} ({lv.daysCount}d)
                    </div>
                    <div className="font-mono-num text-[11px] text-[#64748b]">
                      {lv.startDate}
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                      lv.status === "APPROVED"
                        ? "bg-[#dbeafe] text-[#1e40af]"
                        : lv.status === "REJECTED"
                        ? "bg-[#fee2e2] text-[#dc2626]"
                        : "bg-[#fff7ed] text-[#c2410c]"
                    }`}
                  >
                    {lv.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "LOGS" && (
          <div className="divide-y divide-[#e2e8f0] rounded-2xl border border-[#e2e8f0] bg-white">
            {records.map((r) => (
              <div key={r.id} className="flex items-center justify-between px-4 py-3 text-xs">
                <div>
                  <div className="font-mono-num font-semibold text-[#0f172a]">
                    {r.date}
                  </div>
                  <div className="text-[11px] text-[#64748b]">{r.status}</div>
                </div>
                <div className="font-mono-num text-right text-[#475569]">
                  {Math.floor(r.workedMinutes / 60)}h{" "}
                  {String(r.workedMinutes % 60).padStart(2, "0")}m
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#e2e8f0] bg-white py-1.5">
        <div className="mx-auto grid max-w-md grid-cols-4 gap-1 px-2">
          {[
            { id: "PUNCH", label: "Punch", icon: QrCode },
            { id: "SALARY", label: "Salary", icon: IndianRupee },
            { id: "LEAVES", label: "Leaves", icon: Calendar },
            { id: "LOGS", label: "History", icon: FileText },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as typeof tab)}
                className={`flex flex-col items-center rounded-xl py-1.5 text-[11px] font-semibold ${
                  active ? "text-[#1d4ed8]" : "text-[#64748b]"
                }`}
              >
                <Icon className="mb-0.5 h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>

      {scannerAction && (
        <QrScannerModal
          action={scannerAction}
          requireSelfie={user?.branch?.requireSelfie}
          onClose={() => setScannerAction(null)}
          onSuccess={async () => {
            setScannerAction(null);
            setToast("Attendance recorded");
            await loadData();
          }}
        />
      )}
    </BrandShell>
  );
}
