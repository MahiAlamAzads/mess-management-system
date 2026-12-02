import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";

export interface ReportPayload {
  scope: {
    label: string;
    startISO?: string;
    endISO?: string;
  };
  summary: {
    totalMembers: number;
    activeMembers: number;
    totalDeposited: number;
    totalRefunded?: number;
    totalDailyExpenses: number;
    totalSharedExpenses: number;
    totalUnpaidFines?: number;
    totalExpenses: number;
    totalOtherIncome: number;
    totalFinesAssigned: number;
    totalFinesCollected: number;
    totalMoneyRemaining: number;
  };
  memberBreakdown: Array<{
    fullName: string;
    status: string;
    previousMonthCarry?: number;
    openingBalance: number;
    totalDeposited: number;
    totalDailySpent: number;
    unpaidFinesInScope?: number;
    totalExpense?: number;
    totalFines: number;
    totalFinesPaid: number;
    outstandingFines: number;
    availableBalance: number;
  }>;
  sharedByCategory: Array<{
    label: string;
    amount: number;
  }>;
  details: {
    dailyExpenses: Array<{
      date: string;
      memberName: string;
      amount: number;
      note: string;
    }>;
    deposits: Array<{
      date: string;
      memberName: string;
      type?: "DEPOSIT" | "REFUND";
      amount: number;
      paymentMethod: string;
      reference: string;
      description: string;
    }>;
    fines: Array<{
      date: string;
      memberName: string;
      reason: string;
      amount: number;
      paidAmount: number;
      remainingAmount: number;
      status: string;
    }>;
    otherTransactions: Array<{
      date: string;
      type: string;
      title: string;
      category: string;
      amount: number;
      paidBy: string;
      description: string;
    }>;
  };
}

function bdt(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return amount < 0 ? `-BDT ${formatted}` : `BDT ${formatted}`;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function exportReportToPDF(report: ReportPayload) {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const dateRange =
    report.scope.startISO && report.scope.endISO
      ? `${report.scope.startISO} to ${report.scope.endISO}`
      : "All Time";

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(4, 120, 87);
  doc.text("MessKhata — Monthly Financial Report", 40, 48);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`Period: ${report.scope.label} (${dateRange})`, 40, 66);
  doc.text(`Generated: ${new Date().toLocaleString("en-GB")}`, 40, 80);

  // Summary Table
  autoTable(doc, {
    startY: 96,
    head: [["Metric", "Amount (BDT)"]],
    body: [
      ["Active / Total Members", `${report.summary.activeMembers} / ${report.summary.totalMembers}`],
      ["Net Member Deposits", bdt(report.summary.totalDeposited)],
      ["Total Deposit Refunds", bdt(report.summary.totalRefunded ?? 0)],
      ["Total Daily Member Spending", bdt(report.summary.totalDailyExpenses)],
      ["Total Shared Mess Expenses", bdt(report.summary.totalSharedExpenses)],
      ["Unpaid Fines Added to Expenses", bdt(report.summary.totalUnpaidFines ?? 0)],
      ["Total Combined Expenses", bdt(report.summary.totalExpenses)],
      ["Total Other Income", bdt(report.summary.totalOtherIncome)],
      ["Total Fines Assigned", bdt(report.summary.totalFinesAssigned)],
      ["Total Fines Collected", bdt(report.summary.totalFinesCollected)],
      ["Remaining Mess Fund", bdt(report.summary.totalMoneyRemaining)],
    ],
    theme: "grid",
    headStyles: { fillColor: [4, 120, 87], textColor: 255 },
    styles: { fontSize: 9, cellPadding: 5 },
    columnStyles: { 1: { halign: "right", fontStyle: "bold" } },
  });

  const lastY1 = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 280;

  // Member Breakdown
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text("Member-Wise Financial Ledger", 40, lastY1 + 26);

  autoTable(doc, {
    startY: lastY1 + 36,
    head: [
      [
        "Member",
        "Opening",
        "Deposited",
        "Daily Spent",
        "Fines Due",
        "Balance",
      ],
    ],
    body: report.memberBreakdown.map((m) => [
      m.fullName,
      bdt(m.openingBalance),
      bdt(m.totalDeposited),
      bdt(m.totalExpense ?? m.totalDailySpent),
      bdt(m.outstandingFines),
      bdt(m.availableBalance),
    ]),
    theme: "striped",
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
    styles: { fontSize: 8.5, cellPadding: 4.5 },
    columnStyles: {
      1: { halign: "right" },
      2: { halign: "right" },
      3: { halign: "right" },
      4: { halign: "right" },
      5: { halign: "right", fontStyle: "bold" },
    },
  });

  const lastY2 = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 450;

  if (report.sharedByCategory.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("Shared Expenses by Category", 40, lastY2 + 26);

    autoTable(doc, {
      startY: lastY2 + 36,
      head: [["Category", "Total Amount"]],
      body: report.sharedByCategory.map((c) => [c.label, bdt(c.amount)]),
      theme: "grid",
      headStyles: { fillColor: [51, 65, 85], textColor: 255 },
      styles: { fontSize: 8.5, cellPadding: 4.5 },
      columnStyles: { 1: { halign: "right", fontStyle: "bold" } },
    });
  }

  doc.save(`mess-report-${slugify(report.scope.label)}.pdf`);
}

export function exportReportToExcel(report: ReportPayload) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Summary
  const summaryRows = [
    ["MessKhata Monthly Financial Report"],
    ["Period", report.scope.label],
    [
      "Date Range",
      report.scope.startISO && report.scope.endISO
        ? `${report.scope.startISO} to ${report.scope.endISO}`
        : "All Time",
    ],
    [],
    ["Metric", "Value (BDT)"],
    ["Active Members", report.summary.activeMembers],
    ["Total Members", report.summary.totalMembers],
    ["Net Member Deposits", report.summary.totalDeposited],
    ["Total Deposit Refunds", report.summary.totalRefunded ?? 0],
    ["Total Daily Member Spending", report.summary.totalDailyExpenses],
    ["Total Shared Mess Expenses", report.summary.totalSharedExpenses],
    ["Unpaid Fines Added to Expenses", report.summary.totalUnpaidFines ?? 0],
    ["Total Combined Expenses", report.summary.totalExpenses],
    ["Total Other Income", report.summary.totalOtherIncome],
    ["Total Fines Assigned", report.summary.totalFinesAssigned],
    ["Total Fines Collected", report.summary.totalFinesCollected],
    ["Remaining Mess Fund", report.summary.totalMoneyRemaining],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, "Summary");

  // Sheet 2: Member Breakdown
  const wsMembers = XLSX.utils.json_to_sheet(
    report.memberBreakdown.map((m) => ({
      Member: m.fullName,
      Status: m.status,
      "Prev. Month Carry (BDT)": m.previousMonthCarry ?? 0,
      "Opening Balance (BDT)": m.openingBalance,
      "Deposited (BDT)": m.totalDeposited,
      "Daily Spent (BDT)": m.totalDailySpent,
      "Unpaid Fine in Expense (BDT)": m.unpaidFinesInScope ?? 0,
      "Total Expense (BDT)": m.totalExpense ?? m.totalDailySpent,
      "Fines Assigned (BDT)": m.totalFines,
      "Fines Paid (BDT)": m.totalFinesPaid,
      "Outstanding Fines (BDT)": m.outstandingFines,
      "Available Balance (BDT)": m.availableBalance,
    }))
  );
  XLSX.utils.book_append_sheet(wb, wsMembers, "Member Ledger");

  // Sheet 3: Daily Expenses
  const wsDaily = XLSX.utils.json_to_sheet(
    report.details.dailyExpenses.map((e) => ({
      Date: e.date,
      Member: e.memberName,
      "Amount (BDT)": e.amount,
      Note: e.note,
    }))
  );
  XLSX.utils.book_append_sheet(wb, wsDaily, "Daily Expenses");

  // Sheet 4: Deposits & Refunds
  const wsDeposits = XLSX.utils.json_to_sheet(
    report.details.deposits.map((d) => ({
      Date: d.date,
      Member: d.memberName,
      Type: d.type === "REFUND" ? "Refund" : "Deposit",
      "Amount (BDT)": d.amount,
      Method: d.paymentMethod,
      Reference: d.reference,
      Description: d.description,
    }))
  );
  XLSX.utils.book_append_sheet(wb, wsDeposits, "Deposits & Refunds");

  // Sheet 5: Fines
  const wsFines = XLSX.utils.json_to_sheet(
    report.details.fines.map((f) => ({
      Date: f.date,
      Member: f.memberName,
      Reason: f.reason,
      "Fine Amount (BDT)": f.amount,
      "Paid (BDT)": f.paidAmount,
      "Remaining (BDT)": f.remainingAmount,
      Status: f.status,
    }))
  );
  XLSX.utils.book_append_sheet(wb, wsFines, "Fines");

  // Sheet 6: Shared Expenses & Other Income
  const wsOther = XLSX.utils.json_to_sheet(
    report.details.otherTransactions.map((t) => ({
      Date: t.date,
      Type: t.type,
      Title: t.title,
      Category: t.category,
      "Amount (BDT)": t.amount,
      "Paid By": t.paidBy,
      Description: t.description,
    }))
  );
  XLSX.utils.book_append_sheet(wb, wsOther, "Shared & Other");

  XLSX.writeFile(wb, `mess-report-${slugify(report.scope.label)}.xlsx`);
}
