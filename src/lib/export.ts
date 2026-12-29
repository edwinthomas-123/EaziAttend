"use client";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";

export interface PayslipExportData {
  businessName: string;
  branchName: string;
  employeeName: string;
  employeeCode: string;
  designation: string;
  salaryMode: string;
  baseSalary: number;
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

function inr(n: number): string {
  return `Rs. ${Math.round(n).toLocaleString("en-IN")}`;
}

function hrs(mins: number): string {
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
}

export function downloadPayslipPDF(data: PayslipExportData) {
  const doc = new jsPDF();

  // Header band
  doc.setFillColor(29, 78, 216); // #1d4ed8
  doc.rect(0, 0, 210, 34, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text(data.businessName, 14, 15);

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(`Monthly Salary Slip - ${data.month}`, 14, 23);
  doc.text("EaziAttend by EaziBusiness", 150, 15);
  doc.text(`Branch: ${data.branchName}`, 150, 23);

  // Employee details
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text("Employee Details", 14, 45);

  autoTable(doc, {
    startY: 48,
    theme: "grid",
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42] },
    body: [
      ["Employee Name", data.employeeName, "Employee ID", data.employeeCode],
      ["Designation", data.designation, "Salary Mode", data.salaryMode.replace("_", " ")],
      ["Base Rate", inr(data.baseSalary), "Pay Period", data.month],
    ],
    styles: { fontSize: 9, cellPadding: 3 },
  });

  // Attendance summary
  const afterInfoY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  doc.setFont("helvetica", "bold");
  doc.text("Attendance Summary", 14, afterInfoY);

  autoTable(doc, {
    startY: afterInfoY + 3,
    theme: "grid",
    body: [
      ["Present Days", String(data.presentDays), "Half Days", String(data.halfDays)],
      ["Paid Leaves", String(data.paidLeaveDays), "Unpaid Leaves", String(data.unpaidLeaveDays)],
      ["Holidays & Weekly Offs", `${data.paidHolidays + data.weeklyOffs}`, "Late Marks", String(data.lateCount)],
      ["Total Worked", hrs(data.workedMinutes), "Overtime", hrs(data.overtimeMinutes)],
    ],
    styles: { fontSize: 9, cellPadding: 3 },
  });

  // Earnings & Deductions
  const afterAttY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  doc.setFont("helvetica", "bold");
  doc.text("Earnings & Deductions", 14, afterAttY);

  autoTable(doc, {
    startY: afterAttY + 3,
    theme: "striped",
    head: [["Component", "Type", "Amount"]],
    headStyles: { fillColor: [29, 78, 216], textColor: [255, 255, 255] },
    body: [
      ["Earned Base Salary", "Earning", inr(data.baseEarned)],
      ["Overtime Pay", "Earning", inr(data.overtimePay)],
      ["Late Penalty Deduction", "Deduction", `- ${inr(data.lateDeduction)}`],
      ["Advance / Loan Deduction", "Deduction", `- ${inr(data.advanceDeduction)}`],
      [
        { content: "Net Payable Salary", styles: { fontStyle: "bold" } },
        { content: "NET", styles: { fontStyle: "bold" } },
        { content: inr(data.netPayable), styles: { fontStyle: "bold" } },
      ],
    ],
    styles: { fontSize: 10, cellPadding: 4 },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "This is a system-generated payslip from EaziAttend by EaziBusiness.",
    14,
    finalY
  );

  doc.save(`Payslip_${data.employeeCode}_${data.month}.pdf`);
}

export function buildWhatsAppPayslipText(data: PayslipExportData): string {
  return [
    `*${data.businessName}* — Salary Slip (${data.month})`,
    `Employee: *${data.employeeName}* (${data.employeeCode})`,
    `Present: ${data.presentDays}d | Half: ${data.halfDays}d | Paid Leave: ${data.paidLeaveDays}d`,
    `Worked: ${hrs(data.workedMinutes)} | OT: ${hrs(data.overtimeMinutes)}`,
    `--------------------------`,
    `Earned Base: ₹${Math.round(data.baseEarned).toLocaleString("en-IN")}`,
    `Overtime Pay: +₹${Math.round(data.overtimePay).toLocaleString("en-IN")}`,
    `Late Deduction: -₹${Math.round(data.lateDeduction).toLocaleString("en-IN")}`,
    `Advance Deduction: -₹${Math.round(data.advanceDeduction).toLocaleString("en-IN")}`,
    `*Net Payable: ₹${Math.round(data.netPayable).toLocaleString("en-IN")}*`,
    ``,
    `_Generated via EaziAttend by EaziBusiness_`,
  ].join("\n");
}

export function exportAttendancePayrollExcel(
  rows: Array<Record<string, string | number>>,
  filename: string,
  format: "xlsx" | "csv" = "xlsx"
) {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Payroll_Attendance");

  if (format === "csv") {
    XLSX.writeFile(workbook, `${filename}.csv`, { bookType: "csv" });
  } else {
    XLSX.writeFile(workbook, `${filename}.xlsx`, { bookType: "xlsx" });
  }
}
