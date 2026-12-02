"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertOctagon,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CalendarRange,
  Coins,
  Plus,
  ReceiptText,
  Search,
  Table2,
  TrendingDown,
  Users,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  PeriodOption,
  ScopeFilterValue,
  ScopeSelector,
  buildScopeQueryParams,
} from "@/components/ScopeSelector";
import { StatusBadge } from "@/components/StatusBadge";
import {
  formatDateDisplay,
  formatTaka,
  fromPaisa,
  getCurrentMonthISO,
  toPaisa,
} from "@/lib/money";

interface DashboardResponse {
  scope: { mode: string; label: string; startISO?: string; endISO?: string; periodId?: string };
  todayISO: string;
  currentMonthLabel: string;
  kpis: {
    totalMembers: number;
    activeMembers: number;
    totalPreviousMonthCarry?: number;
    totalDeposited: number;
    totalRefunded?: number;
    totalDailyExpenses: number;
    totalSharedExpenses: number;
    totalUnpaidFines?: number;
    totalExpenses: number;
    totalOtherIncome: number;
    totalFinesAssigned: number;
    totalFinesCollected: number;
    unpaidFineCount: number;
    totalMoneyRemaining: number;
    todayExpenses: number;
    currentMonthExpenses: number;
  };
  memberSummaries: Array<{
    id: string;
    fullName: string;
    phone: string | null;
    status: "ACTIVE" | "INACTIVE";
    previousMonthCarry: number;
    totalDeposited: number;
    totalDailySpent: number;
    unpaidFinesInScope?: number;
    totalExpense?: number;
    totalFines: number;
    totalFinesPaid: number;
    outstandingFines: number;
    availableBalance: number;
  }>;
  expenseTrend: Array<{
    date: string;
    label: string;
    dailyExpense: number;
    sharedExpense: number;
    total: number;
  }>;
  memberChart: Array<{
    id: string;
    name: string;
    deposited: number;
    spent: number;
    outstandingFines: number;
    balance: number;
  }>;
  periods: PeriodOption[];
  recentTransactions: Array<{
    id: string;
    type: string;
    typeLabel: string;
    memberName: string;
    amount: number;
    direction: "IN" | "OUT" | "NEUTRAL";
    date: string;
    description: string;
  }>;
}

type LedgerQuickFilter = "ALL" | "DUE" | "AVAILABLE" | "FINE_DUE" | "HAS_CARRY";

export default function DashboardPage() {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showTrendTable, setShowTrendTable] = useState(false);
  const [showMemberChartTable, setShowMemberChartTable] = useState(false);
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [ledgerFilter, setLedgerFilter] = useState<LedgerQuickFilter>("ALL");
  const [filterInitialized, setFilterInitialized] = useState(false);
  const [scopeFilter, setScopeFilter] = useState<ScopeFilterValue>({
    mode: "period",
    periodId: "",
    month: getCurrentMonthISO(),
  });

  const loadDashboard = useCallback(async (filter: ScopeFilterValue, initial: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const qs = initial ? "" : `?${buildScopeQueryParams(filter).toString()}`;
      const res = await fetch(`/api/dashboard${qs}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to load dashboard.");
        return;
      }
      setData(json);
      if (initial) {
        setFilterInitialized(true);
        if (json.scope?.periodId) {
          setScopeFilter((prev) => ({
            ...prev,
            mode: "period",
            periodId: json.scope.periodId,
          }));
        } else {
          setScopeFilter((prev) => ({ ...prev, mode: "all" }));
        }
      }
    } catch {
      setError("Network error while loading dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(scopeFilter, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleScopeChange = (next: ScopeFilterValue) => {
    setScopeFilter(next);
    if (filterInitialized) {
      loadDashboard(next, false);
    }
  };

  const filteredLedgerRows = useMemo(() => {
    const rows = data?.memberSummaries ?? [];
    const q = ledgerSearch.trim().toLowerCase();
    return rows
      .map((m, idx) => ({ ...m, serial: idx + 1 }))
      .filter((m) => {
        if (q && !m.fullName.toLowerCase().includes(q)) return false;
        if (ledgerFilter === "DUE") return m.availableBalance < 0;
        if (ledgerFilter === "AVAILABLE") return m.availableBalance > 0;
        if (ledgerFilter === "FINE_DUE") return m.outstandingFines > 0;
        if (ledgerFilter === "HAS_CARRY") return m.previousMonthCarry !== 0;
        return true;
      });
  }, [data?.memberSummaries, ledgerSearch, ledgerFilter]);

  const ledgerTotals = useMemo(() => {
    let prevCarryPaisa = 0;
    let prevCarryPlusPaisa = 0;
    let prevCarryMinusPaisa = 0;
    let depositedPaisa = 0;
    let dailySpentPaisa = 0;
    let fineDuePaisa = 0;
    let availablePaisa = 0;
    let creditPaisa = 0;
    let duePaisa = 0;

    for (const m of filteredLedgerRows) {
      const carry = toPaisa(m.previousMonthCarry);
      prevCarryPaisa += carry;
      if (carry > 0) prevCarryPlusPaisa += carry;
      if (carry < 0) prevCarryMinusPaisa += carry;

      depositedPaisa += toPaisa(m.totalDeposited);
      dailySpentPaisa += toPaisa(m.totalExpense ?? m.totalDailySpent);
      fineDuePaisa += toPaisa(m.outstandingFines);

      const bal = toPaisa(m.availableBalance);
      availablePaisa += bal;
      if (bal > 0) creditPaisa += bal;
      if (bal < 0) duePaisa += bal;
    }

    return {
      prevCarry: fromPaisa(prevCarryPaisa),
      prevCarryPlus: fromPaisa(prevCarryPlusPaisa),
      prevCarryMinus: fromPaisa(prevCarryMinusPaisa),
      deposited: fromPaisa(depositedPaisa),
      dailySpent: fromPaisa(dailySpentPaisa),
      fineDue: fromPaisa(fineDuePaisa),
      available: fromPaisa(availablePaisa),
      credit: fromPaisa(creditPaisa),
      due: fromPaisa(duePaisa),
    };
  }, [filteredLedgerRows]);

  const kpis = data?.kpis;

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Mess Overview
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            {data
              ? `Showing ${data.scope.label}${
                  data.scope.startISO && data.scope.endISO
                    ? ` (${formatDateDisplay(data.scope.startISO)} – ${formatDateDisplay(data.scope.endISO)})`
                    : ""
                }`
              : "Loading live mess ledger..."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/daily-expenses" className="btn btn-primary btn-sm">
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Enter Daily Expenses</span>
          </Link>
          <Link href="/deposits" className="btn btn-secondary btn-sm">
            <Wallet className="w-4 h-4" aria-hidden="true" />
            <span>Add Deposit / Refund</span>
          </Link>
          <Link href="/fines" className="btn btn-secondary btn-sm">
            <AlertOctagon className="w-4 h-4" aria-hidden="true" />
            <span>Assign Fine</span>
          </Link>
        </div>
      </div>

      {/* Period Selector */}
      {data && (
        <ScopeSelector
          value={scopeFilter}
          onChange={handleScopeChange}
          periods={data.periods}
        />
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

      {/* KPI Summary Cards */}
      <section aria-label="Key Financial Metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard
            title="Total Money Remaining"
            value={kpis ? formatTaka(kpis.totalMoneyRemaining) : "—"}
            subtitle={
              kpis && (kpis.totalPreviousMonthCarry ?? 0) !== 0
                ? `Actual cash in hand · Incl. Prev. Carry (${formatTaka(kpis.totalPreviousMonthCarry ?? 0, { showSign: true })})`
                : "Actual cash in hand"
            }
            icon={<Coins className="w-5 h-5" aria-hidden="true" />}
            highlight={kpis && kpis.totalMoneyRemaining < 0 ? "danger" : "accent"}
          />
          <KpiCard
            title="Total Money Deposited"
            value={kpis ? formatTaka(kpis.totalDeposited) : "—"}
            subtitle={
              kpis && (kpis.totalRefunded ?? 0) > 0
                ? `Net after ${formatTaka(kpis.totalRefunded ?? 0)} refunded`
                : "Member contributions (টাকা জমা)"
            }
            icon={<Wallet className="w-5 h-5" aria-hidden="true" />}
          />
          <KpiCard
            title="Total Expenses"
            value={kpis ? formatTaka(kpis.totalExpenses) : "—"}
            subtitle={
              kpis
                ? `Daily ${formatTaka(kpis.totalDailyExpenses)} · Shared ${formatTaka(kpis.totalSharedExpenses)}${
                    (kpis.totalUnpaidFines ?? 0) > 0
                      ? ` · Unpaid Fines ${formatTaka(kpis.totalUnpaidFines ?? 0)}`
                      : ""
                  }`
                : "Daily + shared + unpaid fines"
            }
            icon={<TrendingDown className="w-5 h-5" aria-hidden="true" />}
          />
          <KpiCard
            title="Total Fines Collected"
            value={kpis ? formatTaka(kpis.totalFinesCollected) : "—"}
            subtitle={
              kpis
                ? `Assigned ${formatTaka(kpis.totalFinesAssigned)} · ${kpis.unpaidFineCount} open`
                : "Fine collections (জরিমানা)"
            }
            icon={<AlertOctagon className="w-5 h-5" aria-hidden="true" />}
          />
          <KpiCard
            title="Total Members"
            value={kpis ? `${kpis.activeMembers} Active` : "—"}
            subtitle={kpis ? `${kpis.totalMembers} total registered` : "Mess roster"}
            icon={<Users className="w-5 h-5" aria-hidden="true" />}
          />
          <KpiCard
            title="Today's Total Expenses"
            value={kpis ? formatTaka(kpis.todayExpenses) : "—"}
            subtitle={data ? formatDateDisplay(data.todayISO) : "Today"}
            icon={<CalendarDays className="w-5 h-5" aria-hidden="true" />}
          />
          <KpiCard
            title="Current Month's Expenses"
            value={kpis ? formatTaka(kpis.currentMonthExpenses) : "—"}
            subtitle={data?.currentMonthLabel || "This month"}
            icon={<CalendarRange className="w-5 h-5" aria-hidden="true" />}
          />
          <KpiCard
            title="Other Income"
            value={kpis ? formatTaka(kpis.totalOtherIncome) : "—"}
            subtitle="Guest meals & misc. inflows"
            icon={<ReceiptText className="w-5 h-5" aria-hidden="true" />}
          />
        </div>
      </section>

      {/* Dashboard Member Financial Ledger */}
      <section className="card p-4 sm:p-5 space-y-4" aria-labelledby="member-ledger-heading">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 id="member-ledger-heading" className="text-lg font-extrabold flex items-center gap-2">
              <BookOpen className="w-5 h-5" style={{ color: "var(--accent)" }} aria-hidden="true" />
              <span>Member Financial Ledger</span>
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              Prev. Carry + Deposited − Total Expense (Daily + Unpaid Fine) = Available Balance
            </p>
          </div>
          <Link href="/members" className="btn btn-secondary btn-sm self-start md:self-auto">
            <span>Manage Members & Carry</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        {/* 5-Column Ledger Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <LedgerSummaryPill
            label="Prev. Carry"
            value={formatTaka(ledgerTotals.prevCarry, { showSign: true })}
            sub={`+${formatTaka(ledgerTotals.prevCarryPlus)} · ${formatTaka(ledgerTotals.prevCarryMinus)}`}
            tone={
              ledgerTotals.prevCarry < 0
                ? "danger"
                : ledgerTotals.prevCarry > 0
                  ? "positive"
                  : "neutral"
            }
          />
          <LedgerSummaryPill
            label="Deposited"
            value={formatTaka(ledgerTotals.deposited)}
            sub={`${filteredLedgerRows.length} member${filteredLedgerRows.length === 1 ? "" : "s"}`}
            tone="positive"
          />
          <LedgerSummaryPill
            label="Total Expense"
            value={formatTaka(ledgerTotals.dailySpent)}
            sub="Daily + unpaid fines"
            tone="neutral"
          />
          <LedgerSummaryPill
            label="Fine Due"
            value={formatTaka(ledgerTotals.fineDue)}
            sub="Unpaid fines"
            tone={ledgerTotals.fineDue > 0 ? "danger" : "neutral"}
          />
          <LedgerSummaryPill
            label="Available Balance"
            value={formatTaka(ledgerTotals.available)}
            sub={`Credit ${formatTaka(ledgerTotals.credit)} · Due ${formatTaka(ledgerTotals.due)}`}
            tone={ledgerTotals.available < 0 ? "danger" : "accent"}
          />
        </div>

        {/* Search & Quick Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 min-w-[180px]">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
              aria-hidden="true"
            />
            <label htmlFor="dashboard-ledger-search" className="sr-only">
              Search member in ledger
            </label>
            <input
              id="dashboard-ledger-search"
              type="search"
              placeholder="Search member name..."
              value={ledgerSearch}
              onChange={(e) => setLedgerSearch(e.target.value)}
              className="w-full !pl-9 !min-h-[38px] !py-1.5 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter ledger rows">
            {(
              [
                { id: "ALL", label: "All" },
                { id: "DUE", label: "Due (−)" },
                { id: "AVAILABLE", label: "Available (+)" },
                { id: "FINE_DUE", label: "Fine Due" },
                { id: "HAS_CARRY", label: "Prev. Carry" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={ledgerFilter === opt.id}
                onClick={() => setLedgerFilter(opt.id)}
                className={`btn btn-sm !min-h-[36px] ${
                  ledgerFilter === opt.id ? "btn-primary" : "btn-secondary"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Ledger Table */}
        <div className="table-wrapper" role="region" aria-labelledby="member-ledger-heading" tabIndex={0}>
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col" className="w-12">#</th>
                <th scope="col">Member</th>
                <th scope="col" className="text-right">Prev. Carry</th>
                <th scope="col" className="text-right">Deposited</th>
                <th scope="col" className="text-right">Total Expense</th>
                <th scope="col" className="text-right">Fine Due</th>
                <th scope="col" className="text-right">Available Balance</th>
                <th scope="col" className="text-right">Ledger</th>
              </tr>
            </thead>
            <tbody>
              {filteredLedgerRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-8" style={{ color: "var(--text-secondary)" }}>
                    {loading
                      ? "Loading member ledger..."
                      : data?.memberSummaries.length
                        ? "No members match the selected filter."
                        : "No members yet."}
                  </td>
                </tr>
              ) : (
                filteredLedgerRows.map((m) => (
                  <tr key={m.id}>
                    <td className="text-xs font-bold tabular-nums" style={{ color: "var(--text-muted)" }}>
                      #{m.serial}
                    </td>
                    <th scope="row" className="font-semibold">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/members/${m.id}`}
                          className="hover:underline font-semibold"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {m.fullName}
                        </Link>
                        {m.status === "INACTIVE" && (
                          <StatusBadge variant="inactive" label="Inactive" />
                        )}
                      </div>
                    </th>
                    <td className="text-right tabular-nums">
                      <span
                        className={m.previousMonthCarry !== 0 ? "font-semibold" : ""}
                        style={{
                          color:
                            m.previousMonthCarry < 0
                              ? "var(--danger)"
                              : m.previousMonthCarry > 0
                                ? "var(--accent-text)"
                                : "var(--text-muted)",
                        }}
                      >
                        {formatTaka(m.previousMonthCarry, { showSign: true })}
                      </span>
                    </td>
                    <td className="text-right tabular-nums">{formatTaka(m.totalDeposited)}</td>
                    <td className="text-right tabular-nums">
                      <div>{formatTaka(m.totalExpense ?? m.totalDailySpent)}</div>
                      {(m.unpaidFinesInScope ?? 0) > 0 && (
                        <div className="text-[11px]" style={{ color: "var(--danger)" }}>
                          incl. {formatTaka(m.unpaidFinesInScope ?? 0)} fine
                        </div>
                      )}
                    </td>
                    <td className="text-right tabular-nums">
                      {m.outstandingFines > 0 ? (
                        <span className="font-semibold" style={{ color: "var(--danger)" }}>
                          {formatTaka(m.outstandingFines)}
                        </span>
                      ) : (
                        <span style={{ color: "var(--text-muted)" }}>{formatTaka(0)}</span>
                      )}
                    </td>
                    <td className="text-right tabular-nums">
                      <div className="inline-flex items-center justify-end gap-2">
                        <span
                          className="font-bold"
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
                          variant={
                            m.availableBalance < 0
                              ? "due"
                              : m.availableBalance === 0
                                ? "neutral"
                                : "surplus"
                          }
                          label={
                            m.availableBalance < 0
                              ? "Due"
                              : m.availableBalance === 0
                                ? "Settled"
                                : "Available"
                          }
                        />
                      </div>
                    </td>
                    <td className="text-right">
                      <Link href={`/members/${m.id}`} className="btn btn-secondary btn-sm">
                        View
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {filteredLedgerRows.length > 0 && (
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2}>
                    Total ({filteredLedgerRows.length} member
                    {filteredLedgerRows.length === 1 ? "" : "s"})
                  </th>
                  <td
                    className="text-right tabular-nums"
                    style={{
                      color:
                        ledgerTotals.prevCarry < 0
                          ? "var(--danger)"
                          : ledgerTotals.prevCarry > 0
                            ? "var(--accent-text)"
                            : undefined,
                    }}
                  >
                    {formatTaka(ledgerTotals.prevCarry, { showSign: true })}
                  </td>
                  <td className="text-right tabular-nums" style={{ color: "var(--accent-text)" }}>
                    {formatTaka(ledgerTotals.deposited)}
                  </td>
                  <td className="text-right tabular-nums">
                    {formatTaka(ledgerTotals.dailySpent)}
                  </td>
                  <td
                    className="text-right tabular-nums"
                    style={{ color: ledgerTotals.fineDue > 0 ? "var(--danger)" : undefined }}
                  >
                    {formatTaka(ledgerTotals.fineDue)}
                  </td>
                  <td
                    className="text-right tabular-nums"
                    style={{
                      color:
                        ledgerTotals.available < 0
                          ? "var(--danger)"
                          : "var(--accent-text)",
                    }}
                  >
                    {formatTaka(ledgerTotals.available)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {/* Charts Section (with accessible equivalent tables) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Expense Trend Chart */}
        <section className="card p-5 space-y-4" aria-labelledby="trend-chart-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="trend-chart-heading" className="text-base font-bold">
                Daily & Shared Expenses
              </h2>
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                Date-wise mess spending breakdown
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowTrendTable((v) => !v)}
              aria-pressed={showTrendTable}
              className="btn btn-secondary btn-sm"
            >
              <Table2 className="w-4 h-4" aria-hidden="true" />
              <span>{showTrendTable ? "Show Chart" : "Show Data Table"}</span>
            </button>
          </div>

          {loading ? (
            <div className="h-64 flex items-center justify-center text-sm" style={{ color: "var(--text-secondary)" }}>
              Loading chart...
            </div>
          ) : !data || data.expenseTrend.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm" style={{ color: "var(--text-secondary)" }}>
              No expenses recorded in this period yet.
            </div>
          ) : showTrendTable ? (
            <div className="table-wrapper max-h-64 overflow-y-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col" className="text-right">Daily</th>
                    <th scope="col" className="text-right">Shared</th>
                    <th scope="col" className="text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {data.expenseTrend.map((row) => (
                    <tr key={row.date}>
                      <td>{formatDateDisplay(row.date)}</td>
                      <td className="text-right tabular-nums">{formatTaka(row.dailyExpense)}</td>
                      <td className="text-right tabular-nums">{formatTaka(row.sharedExpense)}</td>
                      <td className="text-right font-semibold tabular-nums">{formatTaka(row.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.expenseTrend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="label" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip
                    formatter={(val: unknown) => formatTaka(Number(val ?? 0))}
                    labelFormatter={(lbl) => `Date: ${lbl}`}
                  />
                  <Legend />
                  <Bar
                    dataKey="dailyExpense"
                    name="Daily Member Spending"
                    fill="#047857"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="sharedExpense"
                    name="Shared Mess Bills"
                    fill="#0284c7"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Member-wise Spending Chart */}
        <section className="card p-5 space-y-4" aria-labelledby="member-chart-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="member-chart-heading" className="text-base font-bold">
                Member-Wise Deposits vs Spending
              </h2>
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                Compare each member&apos;s deposits and daily expenses
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowMemberChartTable((v) => !v)}
              aria-pressed={showMemberChartTable}
              className="btn btn-secondary btn-sm"
            >
              <Table2 className="w-4 h-4" aria-hidden="true" />
              <span>{showMemberChartTable ? "Show Chart" : "Show Data Table"}</span>
            </button>
          </div>

          {loading ? (
            <div className="h-64 flex items-center justify-center text-sm" style={{ color: "var(--text-secondary)" }}>
              Loading chart...
            </div>
          ) : !data || data.memberChart.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm" style={{ color: "var(--text-secondary)" }}>
              Add members to view spending comparisons.
            </div>
          ) : showMemberChartTable ? (
            <div className="table-wrapper max-h-64 overflow-y-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Member</th>
                    <th scope="col" className="text-right">Deposited</th>
                    <th scope="col" className="text-right">Spent</th>
                    <th scope="col" className="text-right">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {data.memberChart.map((row) => (
                    <tr key={row.id}>
                      <th scope="row" className="font-semibold">{row.name}</th>
                      <td className="text-right tabular-nums">{formatTaka(row.deposited)}</td>
                      <td className="text-right tabular-nums">{formatTaka(row.spent)}</td>
                      <td className="text-right font-semibold tabular-nums">{formatTaka(row.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.memberChart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="name" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip formatter={(val: unknown) => formatTaka(Number(val ?? 0))} />
                  <Legend />
                  <Bar
                    dataKey="deposited"
                    name="Deposited (৳)"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="spent"
                    name="Daily Spent (৳)"
                    fill="#f59e0b"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Recent Transactions */}
      <section className="space-y-3" aria-labelledby="recent-tx-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="recent-tx-heading" className="text-lg font-bold">
            Recent Activity
          </h2>
          <Link href="/transactions" className="btn btn-secondary btn-sm">
            <span>Full Transaction History</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="table-wrapper" role="region" aria-labelledby="recent-tx-heading" tabIndex={0}>
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Type</th>
                <th scope="col">Member / Account</th>
                <th scope="col">Description</th>
                <th scope="col" className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {!data || data.recentTransactions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-8" style={{ color: "var(--text-secondary)" }}>
                    {loading ? "Loading recent activity..." : "No recent transactions."}
                  </td>
                </tr>
              ) : (
                data.recentTransactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="whitespace-nowrap">{formatDateDisplay(tx.date)}</td>
                    <td>
                      <StatusBadge
                        variant={tx.direction === "IN" ? "in" : "out"}
                        label={tx.typeLabel}
                      />
                    </td>
                    <td className="font-medium">{tx.memberName}</td>
                    <td style={{ color: "var(--text-secondary)" }}>{tx.description}</td>
                    <td
                      className="text-right font-bold tabular-nums whitespace-nowrap"
                      style={{
                        color:
                          tx.direction === "IN"
                            ? "var(--accent-text)"
                            : "var(--danger)",
                      }}
                    >
                      {tx.direction === "IN" ? "+" : "−"}
                      {formatTaka(tx.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function LedgerSummaryPill({
  label,
  value,
  sub,
  tone = "neutral",
}: {
  label: string;
  value: string;
  sub: string;
  tone?: "neutral" | "positive" | "danger" | "accent";
}) {
  const isAccent = tone === "accent";
  return (
    <div
      className="p-3 rounded-xl border"
      style={{
        backgroundColor: isAccent ? "var(--accent-soft)" : "var(--bg-subtle)",
        borderColor: isAccent ? "var(--accent)" : "var(--border-default)",
      }}
    >
      <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-secondary)" }}>
        {label}
      </div>
      <div
        className="text-lg font-extrabold mt-0.5 tabular-nums"
        style={{
          color:
            tone === "danger"
              ? "var(--danger)"
              : tone === "positive" || tone === "accent"
                ? "var(--accent-text)"
                : "var(--text-primary)",
        }}
      >
        {value}
      </div>
      <div className="text-[11px] mt-0.5 truncate tabular-nums" style={{ color: "var(--text-secondary)" }}>
        {sub}
      </div>
    </div>
  );
}

function KpiCard({
  title,
  value,
  subtitle,
  icon,
  highlight,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
  highlight?: "accent" | "danger";
}) {
  return (
    <div className="card p-4 sm:p-5 flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-secondary)" }}>
          {title}
        </span>
        <span
          className="p-2 rounded-xl"
          style={{
            backgroundColor:
              highlight === "danger"
                ? "var(--danger-bg)"
                : highlight === "accent"
                  ? "var(--accent-soft)"
                  : "var(--bg-subtle)",
            color:
              highlight === "danger"
                ? "var(--danger)"
                : highlight === "accent"
                  ? "var(--accent-text)"
                  : "var(--text-secondary)",
          }}
        >
          {icon}
        </span>
      </div>
      <div>
        <div
          className="text-2xl font-extrabold tracking-tight tabular-nums"
          style={{
            color:
              highlight === "danger"
                ? "var(--danger)"
                : highlight === "accent"
                  ? "var(--accent-text)"
                  : "var(--text-primary)",
          }}
        >
          {value}
        </div>
        <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
          {subtitle}
        </p>
      </div>
    </div>
  );
}
