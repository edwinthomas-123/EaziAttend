"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BrandShell } from "@/components/BrandShell";
import {
  buildWhatsAppPayslipText,
  downloadPayslipPDF,
  exportAttendancePayrollExcel,
  type PayslipExportData,
} from "@/lib/export";
import {
  Check,
  Download,
  Edit3,
  FileSpreadsheet,
  RefreshCw,
  Share2,
  X,
} from "lucide-react";

type DashTab = "ATTENDANCE" | "LEAVES" | "PAYROLL" | "SETTINGS" | "AUDIT";

interface EmployeeItem {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  designation: string;
  salaryMode: string;
  baseSalary: number;
  advanceDeduction: number;
  boundDeviceId: string | null;
}

interface BranchItem {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
  qrRefreshSeconds: number;
  allowStaticQr: boolean;
  requireSelfie: boolean;
}

interface ShiftItem {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  halfDayThresholdHours: number;
  overtimeMultiplier: number;
  latePenaltyType: string;
  latePenaltyValue: number;
  weeklyOffDays: number[];
}

interface AttendanceItem {
  id: string;
  date: string;
  punchInAt: string | null;
  punchOutAt: string | null;
  workedMinutes: number;
  lateMinutes: number;
  status: string;
  isManualOverride: boolean;
  overrideNote: string | null;
  user: { id: string; employeeCode: string; name: string };
}

interface LeaveItem {
  id: string;
  type: string;
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string;
  status: string;
  user: { name: string; employeeCode: string };
}

interface PayrollItem {
  id: string;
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
  user: {
    id: string;
    employeeCode: string;
    name: string;
    designation: string;
    salaryMode: string;
    baseSalary: number;
    branch: { name: string } | null;
  };
}

interface AuditItem {
  id: string;
  action: string;
  reason: string;
  createdAt: string;
  actor: { name: string };
}

function inr(n: number) {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

export default function DashboardPage() {
  const [tab, setTab] = useState<DashTab>("ATTENDANCE");
  const [user, setUser] = useState<{
    name: string;
    role: string;
    employeeCode: string;
    businessName: string | null;
  } | null>(null);

  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [holidays, setHolidays] = useState<
    Array<{ id: string; date: string; name: string }>
  >([]);
  const [attendance, setAttendance] = useState<AttendanceItem[]>([]);
  const [leaves, setLeaves] = useState<LeaveItem[]>([]);
  const [payrolls, setPayrolls] = useState<PayrollItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditItem[]>([]);
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [toast, setToast] = useState<string | null>(null);

  // Override Modal
  const [showOverrideModal, setShowOverrideModal] = useState(false);
  const [overrideUserId, setOverrideUserId] = useState("");
  const [overrideDate, setOverrideDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`;
  });
  const [overrideStatus, setOverrideStatus] = useState("PRESENT");
  const [overrideIn, setOverrideIn] = useState("09:30");
  const [overrideOut, setOverrideOut] = useState("18:30");
  const [overrideReason, setOverrideReason] = useState("");

  // Add Employee
  const [newEmpName, setNewEmpName] = useState("");
  const [newEmpEmail, setNewEmpEmail] = useState("");
  const [newEmpMode, setNewEmpMode] = useState("MONTHLY_FIXED");
  const [newEmpSalary, setNewEmpSalary] = useState("18000");

  // Add Holiday
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayName, setHolidayName] = useState("");

  const loadAll = useCallback(async () => {
    const [meRes, setRes, attRes, lvRes, payRes, audRes] = await Promise.all([
      fetch("/api/auth/me"),
      fetch("/api/settings"),
      fetch(`/api/attendance/records?month=${month}`),
      fetch("/api/leaves"),
      fetch(`/api/payroll?month=${month}`),
      fetch("/api/audit-logs"),
    ]);

    if (meRes.ok) {
      const me = await meRes.json();
      setUser({
        name: me.user.name,
        role: me.user.role,
        employeeCode: me.user.employeeCode,
        businessName: me.user.business?.name ?? null,
      });
    }
    if (setRes.ok) {
      const s = await setRes.json();
      setEmployees(s.employees || []);
      setBranches(s.branches || []);
      setShifts(s.shifts || []);
      setHolidays(s.holidays || []);
    }
    if (attRes.ok) setAttendance((await attRes.json()).records || []);
    if (lvRes.ok) setLeaves((await lvRes.json()).leaves || []);
    if (payRes.ok) setPayrolls((await payRes.json()).summaries || []);
    if (audRes.ok) setAuditLogs((await audRes.json()).logs || []);
  }, [month]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleLeaveDecision(id: string, decision: "APPROVED" | "REJECTED") {
    const res = await fetch(`/api/leaves/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      setToast(`Leave ${decision.toLowerCase()}`);
      await loadAll();
    }
  }

  async function handleOverrideSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/attendance/override", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: overrideUserId,
        date: overrideDate,
        status: overrideStatus,
        punchInTime: overrideIn,
        punchOutTime: overrideOut,
        reason: overrideReason,
      }),
    });
    if (res.ok) {
      setShowOverrideModal(false);
      setOverrideReason("");
      setToast("Attendance updated");
      await loadAll();
    }
  }

  async function handleRecalculatePayroll() {
    const res = await fetch(`/api/payroll?month=${month}&recalculate=true`);
    if (res.ok) {
      setPayrolls((await res.json()).summaries || []);
      setToast("Payroll updated");
    }
  }

  async function handleResetDevice(userId: string) {
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "RESET_DEVICE", userId }),
    });
    if (res.ok) {
      setToast("Device reset");
      await loadAll();
    }
  }

  async function handleAddEmployee(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "EMPLOYEE",
        name: newEmpName,
        email: newEmpEmail,
        salaryMode: newEmpMode,
        baseSalary: Number(newEmpSalary),
      }),
    });
    if (res.ok) {
      setNewEmpName("");
      setNewEmpEmail("");
      setToast("Staff added (password: Demo@123)");
      await loadAll();
    }
  }

  function toPayslipData(p: PayrollItem): PayslipExportData {
    return {
      businessName: user?.businessName || "EaziAttend",
      branchName: p.user.branch?.name || "Main Branch",
      employeeName: p.user.name,
      employeeCode: p.user.employeeCode,
      designation: p.user.designation,
      salaryMode: p.user.salaryMode,
      baseSalary: p.user.baseSalary,
      month: p.month,
      presentDays: p.presentDays,
      halfDays: p.halfDays,
      paidLeaveDays: p.paidLeaveDays,
      unpaidLeaveDays: p.unpaidLeaveDays,
      paidHolidays: p.paidHolidays,
      weeklyOffs: p.weeklyOffs,
      lateCount: p.lateCount,
      workedMinutes: p.workedMinutes,
      overtimeMinutes: p.overtimeMinutes,
      baseEarned: p.baseEarned,
      overtimePay: p.overtimePay,
      lateDeduction: p.lateDeduction,
      leaveDeduction: p.leaveDeduction,
      advanceDeduction: p.advanceDeduction,
      netPayable: p.netPayable,
    };
  }

  function handleExport(format: "xlsx" | "csv") {
    const rows = payrolls.map((p) => ({
      ID: p.user.employeeCode,
      Name: p.user.name,
      Mode: p.user.salaryMode,
      Present: p.presentDays,
      Paid_Leave: p.paidLeaveDays,
      Lates: p.lateCount,
      Base_Earned: p.baseEarned,
      OT_Pay: p.overtimePay,
      Deductions: p.lateDeduction + p.advanceDeduction,
      Net_Payable: p.netPayable,
    }));
    exportAttendancePayrollExcel(rows, `Payroll_${month}`, format);
  }

  const pendingLeaves = leaves.filter((l) => l.status === "PENDING");
  const totalPayroll = payrolls.reduce((s, p) => s + p.netPayable, 0);
  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`;
  })();
  const todayPresent = attendance.filter((a) => a.date === todayStr).length;

  return (
    <BrandShell user={user} activePath="/dashboard">
      {toast && (
        <div className="mb-4 flex items-center justify-between rounded-xl bg-[#dbeafe] px-4 py-2 text-xs font-semibold text-[#1e40af]">
          <span>{toast}</span>
          <button onClick={() => setToast(null)}>✕</button>
        </div>
      )}

      {/* 4 Clean KPI Cards */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4">
          <div className="text-xs text-[#64748b]">Total Staff</div>
          <div className="font-mono-num mt-1 text-2xl font-bold text-[#0f172a]">
            {employees.length}
          </div>
        </div>
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4">
          <div className="text-xs text-[#64748b]">Present Today</div>
          <div className="font-mono-num mt-1 text-2xl font-bold text-[#1d4ed8]">
            {todayPresent}
          </div>
        </div>
        <button
          onClick={() => setTab("LEAVES")}
          className="rounded-2xl border border-[#e2e8f0] bg-white p-4 text-left hover:border-[#c2410c]"
        >
          <div className="text-xs text-[#64748b]">Pending Leaves</div>
          <div className="font-mono-num mt-1 text-2xl font-bold text-[#c2410c]">
            {pendingLeaves.length}
          </div>
        </button>
        <button
          onClick={() => setTab("PAYROLL")}
          className="rounded-2xl border border-[#e2e8f0] bg-white p-4 text-left hover:border-[#1d4ed8]"
        >
          <div className="text-xs text-[#64748b]">Payroll ({month})</div>
          <div className="font-mono-num mt-1 text-2xl font-bold text-[#0f172a]">
            {inr(totalPayroll)}
          </div>
        </button>
      </div>

      {/* Minimal Tab Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "ATTENDANCE", label: "Attendance" },
            { id: "LEAVES", label: `Leaves (${pendingLeaves.length})` },
            { id: "PAYROLL", label: "Payroll" },
            { id: "SETTINGS", label: "Team & Rules" },
            { id: "AUDIT", label: "Audit Log" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as DashTab)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === t.id
                  ? "bg-[#1d4ed8] text-white"
                  : "text-[#475569] hover:bg-[#f1f5f9]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="font-mono-num rounded-xl border border-[#cbd5e1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0f172a]"
        />
      </div>

      {/* ATTENDANCE */}
      {tab === "ATTENDANCE" && (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-heading text-base font-bold text-[#0f172a]">
              Attendance ({month})
            </h2>
            <button
              onClick={() => {
                setOverrideUserId(employees[0]?.id || "");
                setShowOverrideModal(true);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-[#1d4ed8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2563eb]"
            >
              <Edit3 className="h-3.5 w-3.5" /> Override
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#e2e8f0] text-[#64748b]">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Staff</th>
                  <th className="py-2 pr-3 font-medium">In / Out</th>
                  <th className="py-2 pr-3 font-medium">Hours</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0]">
                {attendance.slice(0, 30).map((a) => (
                  <tr key={a.id}>
                    <td className="font-mono-num py-2.5 pr-3 text-[#475569]">
                      {a.date}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-[#0f172a]">
                      {a.user.name}
                    </td>
                    <td className="font-mono-num py-2.5 pr-3 text-[#475569]">
                      {a.punchInAt
                        ? new Date(a.punchInAt).toLocaleTimeString("en-IN", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "--"}{" "}
                      –{" "}
                      {a.punchOutAt
                        ? new Date(a.punchOutAt).toLocaleTimeString("en-IN", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "--"}
                    </td>
                    <td className="font-mono-num py-2.5 pr-3">
                      {Math.floor(a.workedMinutes / 60)}h{" "}
                      {String(a.workedMinutes % 60).padStart(2, "0")}m
                    </td>
                    <td className="py-2.5">
                      <span className="rounded-full bg-[#f1f5f9] px-2 py-0.5 text-[10px] font-semibold text-[#0f172a]">
                        {a.status}
                      </span>
                      {a.lateMinutes > 0 && (
                        <span className="ml-1.5 text-[10px] font-semibold text-[#c2410c]">
                          Late {a.lateMinutes}m
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LEAVES */}
      {tab === "LEAVES" && (
        <div className="divide-y divide-[#e2e8f0] rounded-2xl border border-[#e2e8f0] bg-white">
          {leaves.length === 0 && (
            <p className="p-6 text-center text-xs text-[#64748b]">
              No leave requests.
            </p>
          )}
          {leaves.map((lv) => (
            <div
              key={lv.id}
              className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-bold text-[#0f172a]">{lv.user.name}</span>
                  <span className="rounded-full bg-[#dbeafe] px-2 py-0.5 text-[10px] font-semibold text-[#1e40af]">
                    {lv.type.replace("_", " ")} • {lv.daysCount}d
                  </span>
                </div>
                <div className="font-mono-num mt-0.5 text-[11px] text-[#64748b]">
                  {lv.startDate} → {lv.endDate} • {lv.reason}
                </div>
              </div>
              {lv.status === "PENDING" ? (
                <div className="flex gap-2">
                  <button
                    onClick={() => handleLeaveDecision(lv.id, "APPROVED")}
                    className="flex items-center gap-1 rounded-xl bg-[#1d4ed8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2563eb]"
                  >
                    <Check className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button
                    onClick={() => handleLeaveDecision(lv.id, "REJECTED")}
                    className="flex items-center gap-1 rounded-xl bg-[#fee2e2] px-3 py-1.5 text-xs font-semibold text-[#dc2626]"
                  >
                    <X className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              ) : (
                <span className="text-xs font-semibold text-[#64748b]">
                  {lv.status}
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* PAYROLL */}
      {tab === "PAYROLL" && (
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-base font-bold text-[#0f172a]">
              Salary Register ({month})
            </h2>
            <div className="flex gap-2">
              <button
                onClick={handleRecalculatePayroll}
                className="flex items-center gap-1 rounded-xl border border-[#cbd5e1] px-3 py-1.5 text-xs font-semibold text-[#475569] hover:bg-[#f1f5f9]"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Sync
              </button>
              <button
                onClick={() => handleExport("xlsx")}
                className="flex items-center gap-1 rounded-xl bg-[#1d4ed8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2563eb]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
              </button>
              <button
                onClick={() => handleExport("csv")}
                className="flex items-center gap-1 rounded-xl border border-[#cbd5e1] px-3 py-1.5 text-xs font-semibold text-[#475569] hover:bg-[#f1f5f9]"
              >
                CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#e2e8f0] text-[#64748b]">
                  <th className="py-2 pr-3 font-medium">Staff</th>
                  <th className="py-2 pr-3 font-medium">Days</th>
                  <th className="py-2 pr-3 font-medium">Earned + OT</th>
                  <th className="py-2 pr-3 font-medium">Deductions</th>
                  <th className="py-2 pr-3 font-medium">Net Payable</th>
                  <th className="py-2 font-medium">Slip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0]">
                {payrolls.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-[#0f172a]">
                        {p.user.name}
                      </div>
                      <div className="font-mono-num text-[11px] text-[#64748b]">
                        {p.user.salaryMode.replace("_", " ")} • {inr(p.user.baseSalary)}
                      </div>
                    </td>
                    <td className="font-mono-num py-3 pr-3 text-[#475569]">
                      {p.presentDays}P / {p.paidLeaveDays}L
                    </td>
                    <td className="font-mono-num py-3 pr-3">
                      {inr(p.baseEarned + p.overtimePay)}
                    </td>
                    <td className="font-mono-num py-3 pr-3 text-[#dc2626]">
                      -{inr(p.lateDeduction + p.advanceDeduction)}
                    </td>
                    <td className="font-mono-num py-3 pr-3 text-sm font-bold text-[#1d4ed8]">
                      {inr(p.netPayable)}
                    </td>
                    <td className="py-3">
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => downloadPayslipPDF(toPayslipData(p))}
                          title="PDF"
                          className="rounded-lg bg-[#dbeafe] p-1.5 text-[#1e40af]"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() =>
                            window.open(
                              `https://wa.me/?text=${encodeURIComponent(
                                buildWhatsAppPayslipText(toPayslipData(p))
                              )}`,
                              "_blank"
                            )
                          }
                          title="WhatsApp"
                          className="rounded-lg bg-[#f1f5f9] p-1.5 text-[#0f172a]"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SETTINGS */}
      {tab === "SETTINGS" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 lg:col-span-2">
            <h3 className="font-heading mb-3 text-sm font-bold text-[#0f172a]">
              Staff &amp; Bound Devices
            </h3>
            <div className="mb-4 divide-y divide-[#e2e8f0] text-xs">
              {employees.map((e) => (
                <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <span className="font-semibold text-[#0f172a]">{e.name}</span>{" "}
                    <span className="font-mono-num text-[#64748b]">
                      ({e.employeeCode}) • {inr(e.baseSalary)}
                    </span>
                  </div>
                  {e.boundDeviceId ? (
                    <button
                      onClick={() => handleResetDevice(e.id)}
                      className="rounded-lg bg-[#fee2e2] px-2.5 py-1 text-[11px] font-semibold text-[#dc2626]"
                    >
                      Reset Phone
                    </button>
                  ) : (
                    <span className="text-[11px] text-[#64748b]">No phone bound</span>
                  )}
                </div>
              ))}
            </div>
            <form onSubmit={handleAddEmployee} className="grid gap-2 sm:grid-cols-5">
              <input
                required
                placeholder="Name"
                value={newEmpName}
                onChange={(e) => setNewEmpName(e.target.value)}
                className="rounded-xl border border-[#cbd5e1] px-3 py-1.5 text-xs"
              />
              <input
                required
                type="email"
                placeholder="Email"
                value={newEmpEmail}
                onChange={(e) => setNewEmpEmail(e.target.value)}
                className="rounded-xl border border-[#cbd5e1] px-3 py-1.5 text-xs"
              />
              <select
                value={newEmpMode}
                onChange={(e) => setNewEmpMode(e.target.value)}
                className="rounded-xl border border-[#cbd5e1] px-2 py-1.5 text-xs"
              >
                <option value="MONTHLY_FIXED">Monthly</option>
                <option value="DAILY_WAGE">Daily</option>
                <option value="HOURLY_RATE">Hourly</option>
              </select>
              <input
                required
                type="number"
                placeholder="Rate (₹)"
                value={newEmpSalary}
                onChange={(e) => setNewEmpSalary(e.target.value)}
                className="font-mono-num rounded-xl border border-[#cbd5e1] px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#1d4ed8] py-1.5 text-xs font-semibold text-white hover:bg-[#2563eb]"
              >
                Add Staff
              </button>
            </form>
          </div>

          {shifts[0] && (
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
              <h3 className="font-heading mb-3 text-sm font-bold text-[#0f172a]">
                Shift Rules
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <input
                  type="time"
                  value={shifts[0].startTime}
                  onChange={(e) => {
                    const next = [...shifts];
                    next[0] = { ...next[0], startTime: e.target.value };
                    setShifts(next);
                  }}
                  className="font-mono-num rounded-xl border border-[#cbd5e1] px-3 py-1.5"
                />
                <input
                  type="time"
                  value={shifts[0].endTime}
                  onChange={(e) => {
                    const next = [...shifts];
                    next[0] = { ...next[0], endTime: e.target.value };
                    setShifts(next);
                  }}
                  className="font-mono-num rounded-xl border border-[#cbd5e1] px-3 py-1.5"
                />
                <input
                  type="number"
                  value={shifts[0].graceMinutes}
                  onChange={(e) => {
                    const next = [...shifts];
                    next[0] = { ...next[0], graceMinutes: Number(e.target.value) };
                    setShifts(next);
                  }}
                  placeholder="Grace mins"
                  className="font-mono-num rounded-xl border border-[#cbd5e1] px-3 py-1.5"
                />
                <input
                  type="number"
                  step="0.1"
                  value={shifts[0].overtimeMultiplier}
                  onChange={(e) => {
                    const next = [...shifts];
                    next[0] = {
                      ...next[0],
                      overtimeMultiplier: Number(e.target.value),
                    };
                    setShifts(next);
                  }}
                  placeholder="OT multiplier"
                  className="font-mono-num rounded-xl border border-[#cbd5e1] px-3 py-1.5"
                />
              </div>
              <button
                onClick={async () => {
                  await fetch("/api/settings", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ entity: "SHIFT", ...shifts[0] }),
                  });
                  setToast("Shift saved");
                }}
                className="mt-3 rounded-xl bg-[#1d4ed8] px-4 py-1.5 text-xs font-semibold text-white"
              >
                Save Shift
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
            <h3 className="font-heading mb-3 text-sm font-bold text-[#0f172a]">
              Geofence &amp; Holidays
            </h3>
            {branches[0] && (
              <div className="mb-4 flex items-center gap-2 text-xs">
                <span className="text-[#475569]">Radius (m):</span>
                <input
                  type="number"
                  value={branches[0].geofenceRadiusMeters}
                  onChange={(e) => {
                    const next = [...branches];
                    next[0] = {
                      ...next[0],
                      geofenceRadiusMeters: Number(e.target.value),
                    };
                    setBranches(next);
                  }}
                  className="font-mono-num w-24 rounded-xl border border-[#cbd5e1] px-2.5 py-1.5"
                />
                <button
                  onClick={async () => {
                    await fetch("/api/settings", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ entity: "BRANCH", ...branches[0] }),
                    });
                    setToast("Branch saved");
                  }}
                  className="rounded-xl bg-[#1d4ed8] px-3 py-1.5 font-semibold text-white"
                >
                  Save
                </button>
              </div>
            )}
            <div className="mb-2 space-y-1 text-xs">
              {holidays.map((h) => (
                <div key={h.id} className="flex justify-between text-[#475569]">
                  <span>{h.name}</span>
                  <span className="font-mono-num">{h.date}</span>
                </div>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await fetch("/api/settings", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    entity: "HOLIDAY",
                    date: holidayDate,
                    name: holidayName,
                  }),
                });
                setHolidayDate("");
                setHolidayName("");
                setToast("Holiday added");
                await loadAll();
              }}
              className="flex gap-2"
            >
              <input
                type="date"
                required
                value={holidayDate}
                onChange={(e) => setHolidayDate(e.target.value)}
                className="rounded-xl border border-[#cbd5e1] px-2 py-1 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Holiday name"
                value={holidayName}
                onChange={(e) => setHolidayName(e.target.value)}
                className="flex-1 rounded-xl border border-[#cbd5e1] px-2.5 py-1 text-xs"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#1d4ed8] px-3 py-1 text-xs font-semibold text-white"
              >
                Add
              </button>
            </form>
          </div>
        </div>
      )}

      {/* AUDIT */}
      {tab === "AUDIT" && (
        <div className="divide-y divide-[#e2e8f0] rounded-2xl border border-[#e2e8f0] bg-white">
          {auditLogs.map((log) => (
            <div key={log.id} className="flex items-center justify-between p-4 text-xs">
              <div>
                <div className="font-semibold text-[#0f172a]">
                  {log.action} • {log.actor.name}
                </div>
                <div className="text-[#64748b]">{log.reason}</div>
              </div>
              <span className="font-mono-num text-[11px] text-[#64748b]">
                {new Date(log.createdAt).toLocaleDateString("en-IN")}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Override Modal */}
      {showOverrideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={handleOverrideSubmit}
            className="w-full max-w-sm space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-sm font-bold text-[#0f172a]">
                Manual Override
              </h3>
              <button type="button" onClick={() => setShowOverrideModal(false)}>
                ✕
              </button>
            </div>
            <select
              value={overrideUserId}
              onChange={(e) => setOverrideUserId(e.target.value)}
              className="w-full rounded-xl border border-[#cbd5e1] px-3 py-2 text-xs"
            >
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                required
                value={overrideDate}
                onChange={(e) => setOverrideDate(e.target.value)}
                className="rounded-xl border border-[#cbd5e1] px-3 py-2 text-xs"
              />
              <select
                value={overrideStatus}
                onChange={(e) => setOverrideStatus(e.target.value)}
                className="rounded-xl border border-[#cbd5e1] px-3 py-2 text-xs"
              >
                <option value="PRESENT">PRESENT</option>
                <option value="HALF_DAY">HALF_DAY</option>
                <option value="ABSENT">ABSENT</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="time"
                value={overrideIn}
                onChange={(e) => setOverrideIn(e.target.value)}
                className="rounded-xl border border-[#cbd5e1] px-3 py-2 text-xs"
              />
              <input
                type="time"
                value={overrideOut}
                onChange={(e) => setOverrideOut(e.target.value)}
                className="rounded-xl border border-[#cbd5e1] px-3 py-2 text-xs"
              />
            </div>
            <input
              type="text"
              required
              placeholder="Reason"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              className="w-full rounded-xl border border-[#cbd5e1] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-[#1d4ed8] py-2 text-xs font-semibold text-white"
            >
              Save Override
            </button>
          </form>
        </div>
      )}
    </BrandShell>
  );
}
