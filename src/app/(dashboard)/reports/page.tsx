"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { useLang } from "@/components/LanguageProvider";
import {
  PeriodOption,
  ScopeFilterValue,
  ScopeSelector,
  buildScopeQueryParams,
} from "@/components/ScopeSelector";
import { StatusBadge } from "@/components/StatusBadge";
import {
  ReportPayload,
  exportReportToExcel,
  exportReportToPDF,
} from "@/lib/export-reports";
import { formatDateDisplay, formatTaka, getCurrentMonthISO } from "@/lib/money";

interface ReportApiResponse extends ReportPayload {
  periods: PeriodOption[];
  memberBreakdown: Array<
    ReportPayload["memberBreakdown"][number] & {
      id: string;
    }
  >;
}

export default function ReportsPage() {
  const { lang, bi } = useLang();
  const [report, setReport] = useState<ReportApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const [scopeFilter, setScopeFilter] = useState<ScopeFilterValue>({
    mode: "month",
    periodId: "",
    month: getCurrentMonthISO(),
  });

  const loadReport = useCallback(async (filter: ScopeFilterValue, initial: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const qs = initial ? "" : `?${buildScopeQueryParams(filter).toString()}`;
      const res = await fetch(`/api/reports${qs}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to generate report.");
        return;
      }
      setReport(json);
      if (initial && json.periods?.length > 0) {
        const active = json.periods.find((p: PeriodOption) => p.isActive);
        if (active) {
          setScopeFilter((prev) => ({ ...prev, periodId: active.id }));
        }
      }
    } catch {
      setError("Network error while loading monthly report.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReport(scopeFilter, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleScopeChange = (next: ScopeFilterValue) => {
    setScopeFilter(next);
    loadReport(next, false);
  };

  const handleExportPDF = async () => {
    if (!report) return;
    setExportStatus(
      bi(
        `Generating Bangla PDF report for ${report.scope.label}...`,
        `${report.scope.label}-এর PDF তৈরি হচ্ছে...`
      )
    );
    await exportReportToPDF(report, lang);
    setExportStatus(
      bi(
        `Exported PDF report for ${report.scope.label}.`,
        `${report.scope.label}-এর PDF ডাউনলোড হয়েছে।`
      )
    );
  };

  const handleExportExcel = () => {
    if (!report) return;
    exportReportToExcel(report);
    setExportStatus(
      bi(
        `Exported Excel workbook for ${report.scope.label}.`,
        `${report.scope.label}-এর Excel ডাউনলোড হয়েছে।`
      )
    );
  };

  const s = report?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {bi("Monthly & Period Reports", "মাসিক ও পিরিয়ড রিপোর্ট")}
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            {report
              ? `${bi("Statement for", "হিসাব বিবরণী:")} ${report.scope.label}${
                  report.scope.startISO && report.scope.endISO
                    ? ` (${formatDateDisplay(report.scope.startISO)} – ${formatDateDisplay(report.scope.endISO)})`
                    : ""
                }`
              : bi(
                  "Generate complete mess financial summaries and export to PDF or Excel.",
                  "মেসের সম্পূর্ণ আর্থিক রিপোর্ট দেখুন এবং PDF বা Excel-এ ডাউনলোড করুন।"
                )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!report || loading}
            onClick={handleExportPDF}
            className="btn btn-primary"
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            <span>{bi("Export PDF", "PDF ডাউনলোড")}</span>
          </button>
          <button
            type="button"
            disabled={!report || loading}
            onClick={handleExportExcel}
            className="btn btn-secondary"
          >
            <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            <span>{bi("Export Excel (.xlsx)", "Excel ডাউনলোড")}</span>
          </button>
        </div>
      </div>

      {report && (
        <ScopeSelector
          value={scopeFilter}
          onChange={handleScopeChange}
          periods={report.periods}
          label="Report Period"
        />
      )}

      {exportStatus && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl border text-sm font-medium flex items-center gap-2"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent-text)",
            borderColor: "var(--accent)",
          }}
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{exportStatus}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl border text-sm font-medium"
          style={{
            backgroundColor: "var(--danger-bg)",
            color: "var(--danger)",
            borderColor: "var(--danger-border)",
          }}
        >
          {error}
        </div>
      )}

      {/* Report KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-label="Report summary metrics">
        <MetricCard
          label={
            s && (s.totalRefunded ?? 0) > 0
              ? `Net Deposits (Refunded ${formatTaka(s.totalRefunded ?? 0)})`
              : "Total Member Deposits"
          }
          value={s ? formatTaka(s.totalDeposited) : "—"}
          accent="positive"
        />
        <MetricCard
          label={
            s && (s.totalUnpaidFines ?? 0) > 0
              ? `Total Expenses (incl. ${formatTaka(s.totalUnpaidFines ?? 0)} Unpaid Fines)`
              : "Total Daily Member Spending"
          }
          value={s ? formatTaka(s.totalExpenses) : "—"}
        />
        <MetricCard label="Total Shared Expenses" value={s ? formatTaka(s.totalSharedExpenses) : "—"} />
        <MetricCard
          label="Total Fines (Collected / Assigned)"
          value={s ? `${formatTaka(s.totalFinesCollected)} / ${formatTaka(s.totalFinesAssigned)}` : "—"}
        />
        <MetricCard label="Other Income" value={s ? formatTaka(s.totalOtherIncome) : "—"} />
        <MetricCard
          label="Remaining Mess Fund"
          value={s ? formatTaka(s.totalMoneyRemaining) : "—"}
          accent={s && s.totalMoneyRemaining < 0 ? "danger" : "positive"}
        />
      </section>

      {/* Member-wise Breakdown */}
      <section className="space-y-3" aria-labelledby="report-members-heading">
        <h2 id="report-members-heading" className="text-lg font-bold">
          Member-Wise Financial Breakdown
        </h2>
        <div className="table-wrapper" role="region" aria-labelledby="report-members-heading" tabIndex={0}>
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Member</th>
                <th scope="col" className="text-right">Prev. Carry</th>
                <th scope="col" className="text-right">Opening</th>
                <th scope="col" className="text-right">Deposits</th>
                <th scope="col" className="text-right">Total Expense</th>
                <th scope="col" className="text-right">Fines Assigned</th>
                <th scope="col" className="text-right">Fines Paid</th>
                <th scope="col" className="text-right">Outstanding Fine</th>
                <th scope="col" className="text-right">Current Balance</th>
              </tr>
            </thead>
            <tbody>
              {!report || report.memberBreakdown.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-8" style={{ color: "var(--text-secondary)" }}>
                    {loading ? "Generating report..." : "No member records available."}
                  </td>
                </tr>
              ) : (
                report.memberBreakdown.map((m) => (
                  <tr key={m.id}>
                    <th scope="row" className="font-semibold">
                      <Link
                        href={`/members/${m.id}`}
                        className="hover:underline"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {m.fullName}
                      </Link>
                    </th>
                    <td className="text-right tabular-nums">
                      <span
                        style={{
                          color:
                            (m.previousMonthCarry ?? 0) < 0
                              ? "var(--danger)"
                              : (m.previousMonthCarry ?? 0) > 0
                                ? "var(--accent-text)"
                                : "var(--text-muted)",
                        }}
                      >
                        {formatTaka(m.previousMonthCarry ?? 0, { showSign: true })}
                      </span>
                    </td>
                    <td className="text-right tabular-nums">{formatTaka(m.openingBalance)}</td>
                    <td className="text-right tabular-nums" style={{ color: "var(--accent-text)" }}>
                      {formatTaka(m.totalDeposited)}
                    </td>
                    <td className="text-right tabular-nums">
                      <div>{formatTaka(m.totalExpense ?? m.totalDailySpent)}</div>
                      {(m.unpaidFinesInScope ?? 0) > 0 && (
                        <div className="text-[11px]" style={{ color: "var(--danger)" }}>
                          Daily {formatTaka(m.totalDailySpent)} + Fine{" "}
                          {formatTaka(m.unpaidFinesInScope ?? 0)}
                        </div>
                      )}
                    </td>
                    <td className="text-right tabular-nums">{formatTaka(m.totalFines)}</td>
                    <td className="text-right tabular-nums">{formatTaka(m.totalFinesPaid)}</td>
                    <td className="text-right tabular-nums">
                      <span style={{ color: m.outstandingFines > 0 ? "var(--danger)" : undefined }}>
                        {formatTaka(m.outstandingFines)}
                      </span>
                    </td>
                    <td className="text-right font-bold tabular-nums">
                      <div className="inline-flex items-center gap-2">
                        <span
                          style={{
                            color:
                              m.availableBalance < 0
                                ? "var(--danger)"
                                : "var(--accent-text)",
                          }}
                        >
                          {formatTaka(m.availableBalance)}
                        </span>
                        <StatusBadge
                          variant={m.availableBalance < 0 ? "due" : "surplus"}
                          label={m.availableBalance < 0 ? "Owes" : "Credit"}
                        />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Shared Expenses Category Summary */}
      {report && report.sharedByCategory.length > 0 && (
        <section className="space-y-3" aria-labelledby="report-shared-heading">
          <h2 id="report-shared-heading" className="text-lg font-bold">
            Shared Mess Expenses by Category
          </h2>
          <div className="table-wrapper" role="region" aria-labelledby="report-shared-heading" tabIndex={0}>
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col" className="text-right">Total Spent</th>
                </tr>
              </thead>
              <tbody>
                {report.sharedByCategory.map((c) => (
                  <tr key={c.label}>
                    <th scope="row" className="font-semibold">{c.label}</th>
                    <td className="text-right font-bold tabular-nums">{formatTaka(c.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Total Shared Expenses</th>
                  <td className="text-right tabular-nums">
                    {formatTaka(report.summary.totalSharedExpenses)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function MetricCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: "positive" | "danger";
}) {
  return (
    <div className="card p-4">
      <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-secondary)" }}>
        {label}
      </div>
      <div
        className="text-2xl font-extrabold mt-1 tabular-nums"
        style={{
          color:
            accent === "danger"
              ? "var(--danger)"
              : accent === "positive"
                ? "var(--accent-text)"
                : "var(--text-primary)",
        }}
      >
        {value}
      </div>
    </div>
  );
}
