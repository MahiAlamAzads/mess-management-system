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
import { useLang } from "@/components/LanguageProvider";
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
  getTransactionTypeLabel,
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
  const { lang, bi } = useLang();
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
            {bi("Mess Overview", "মেস ওভারভিউ")}
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            {data
              ? `${bi("Showing", "দেখানো হচ্ছে")} ${data.scope.label}${
                  data.scope.startISO && data.scope.endISO
                    ? ` (${formatDateDisplay(data.scope.startISO)} – ${formatDateDisplay(data.scope.endISO)})`
                    : ""
                }`
              : bi("Loading live mess ledger...", "মেস লেজার লোড হচ্ছে...")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/daily-expenses" className="btn btn-primary btn-sm">
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{bi("Enter Daily Expenses", "দৈনিক খরচ লিখুন")}</span>
          </Link>
          <Link href="/deposits" className="btn btn-secondary btn-sm">
            <Wallet className="w-4 h-4" aria-hidden="true" />
            <span>{bi("Add Deposit / Refund", "জমা / ফেরত")}</span>
          </Link>
          <Link href="/fines" className="btn btn-secondary btn-sm">
            <AlertOctagon className="w-4 h-4" aria-hidden="true" />
            <span>{bi("Assign Fine", "জরিমানা দিন")}</span>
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
      <section aria-label={bi("Key Financial Metrics", "প্রধান আর্থিক তথ্য")}>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard
            title={bi("Total Money Remaining", "মেস ফান্ডে অবশিষ্ট")}
            value={kpis ? formatTaka(kpis.totalMoneyRemaining) : "—"}
            subtitle={
              kpis && (kpis.totalPreviousMonthCarry ?? 0) !== 0
                ? `${bi("Actual cash in hand · Incl. Prev. Carry", "হাতে নগদ · আগের জেরসহ")} (${formatTaka(kpis.totalPreviousMonthCarry ?? 0, { showSign: true })})`
                : bi("Actual cash in hand", "হাতে নগদ টাকা")
            }
            icon={<Coins className="w-5 h-5" aria-hidden="true" />}
            highlight={kpis && kpis.totalMoneyRemaining < 0 ? "danger" : "accent"}
          />
          <KpiCard
            title={bi("Total Money Deposited", "মোট টাকা জমা")}
            value={kpis ? formatTaka(kpis.totalDeposited) : "—"}
            subtitle={
              kpis && (kpis.totalRefunded ?? 0) > 0
                ? `${bi("Net after", "ফেরত বাদে নিট")} ${formatTaka(kpis.totalRefunded ?? 0)} ${bi("refunded", "ফেরত")}`
                : bi("Member contributions (টাকা জমা)", "সদস্যদের মোট জমা")
            }
            icon={<Wallet className="w-5 h-5" aria-hidden="true" />}
          />
          <KpiCard
            title={bi("Total Expenses", "মোট খরচ")}
            value={kpis ? formatTaka(kpis.totalExpenses) : "—"}
            subtitle={
              kpis
                ? `${bi("Daily", "দৈনিক")} ${formatTaka(kpis.totalDailyExpenses)} · ${bi("Shared", "শেয়ার্ড")} ${formatTaka(kpis.totalSharedExpenses)}${
                    (kpis.totalUnpaidFines ?? 0) > 0
                      ? ` · ${bi("Unpaid Fines", "বাকি জরিমানা")} ${formatTaka(kpis.totalUnpaidFines ?? 0)}`
                      : ""
                  }`
                : bi("Daily + shared + unpaid fines", "দৈনিক + শেয়ার্ড + বাকি জরিমানা")
            }
            icon={<TrendingDown className="w-5 h-5" aria-hidden="true" />}
          />
          <KpiCard
            title={bi("Total Fines Collected", "আদায় কৃত জরিমানা")}
            value={kpis ? formatTaka(kpis.totalFinesCollected) : "—"}
            subtitle={
              kpis
                ? `${bi("Assigned", "মোট")} ${formatTaka(kpis.totalFinesAssigned)} · ${kpis.unpaidFineCount} ${bi("open", "বাকি")}`
                : bi("Fine collections (জরিমানা)", "জরিমানা আদায়")
            }
            icon={<AlertOctagon className="w-5 h-5" aria-hidden="true" />}
          />
          <KpiCard
            title={bi("Total Members", "মোট সদস্য")}
            value={kpis ? `${kpis.activeMembers} ${bi("Active", "সক্রিয়")}` : "—"}
            subtitle={kpis ? `${kpis.totalMembers} ${bi("total registered", "জন নিবন্ধিত")}` : bi("Mess roster", "মেস তালিকা")}
            icon={<Users className="w-5 h-5" aria-hidden="true" />}
          />
          <KpiCard
            title={bi("Today's Total Expenses", "আজকের মোট খরচ")}
            value={kpis ? formatTaka(kpis.todayExpenses) : "—"}
            subtitle={data ? formatDateDisplay(data.todayISO) : bi("Today", "আজ")}
            icon={<CalendarDays className="w-5 h-5" aria-hidden="true" />}
          />
          <KpiCard
            title={bi("Current Month's Expenses", "চলতি মাসের খরচ")}
            value={kpis ? formatTaka(kpis.currentMonthExpenses) : "—"}
            subtitle={data?.currentMonthLabel || bi("This month", "চলতি মাস")}
            icon={<CalendarRange className="w-5 h-5" aria-hidden="true" />}
          />
          <KpiCard
            title={bi("Other Income", "অন্যান্য আয়")}
            value={kpis ? formatTaka(kpis.totalOtherIncome) : "—"}
            subtitle={bi("Guest meals & misc. inflows", "অতিথি ও অন্যান্য আয়")}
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
              <span>{bi("Member Financial Ledger", "সদস্য আর্থিক লেজার")}</span>
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              {bi(
                "Prev. Carry + Deposited − Total Expense (Daily + Unpaid Fine) = Available Balance",
                "আগের জের + মোট জমা − মোট খরচ (দৈনিক + বাকি জরিমানা) = বর্তমান ব্যালেন্স"
              )}
            </p>
          </div>
          <Link href="/members" className="btn btn-secondary btn-sm self-start md:self-auto">
            <span>{bi("Manage Members & Carry", "সদস্য ও আগের জের")}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        {/* 4-Column Ledger Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <LedgerSummaryPill
            label={bi("Prev. Carry", "আগের জের")}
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
            label={bi("Deposited", "মোট জমা")}
            value={formatTaka(ledgerTotals.deposited)}
            sub={`${filteredLedgerRows.length} ${bi(filteredLedgerRows.length === 1 ? "member" : "members", "জন সদস্য")}`}
            tone="positive"
          />
          <LedgerSummaryPill
            label={bi("Total Expense", "মোট খরচ")}
            value={formatTaka(ledgerTotals.dailySpent)}
            sub={
              ledgerTotals.fineDue > 0
                ? `${bi("Incl.", "জরিমানাসহ")} ${formatTaka(ledgerTotals.fineDue)} ${bi("unpaid fine", "বাকি")}`
                : bi("Daily + unpaid fines", "দৈনিক + বাকি জরিমানা")
            }
            tone="neutral"
          />
          <LedgerSummaryPill
            label={bi("Available Balance", "বর্তমান ব্যালেন্স")}
            value={formatTaka(ledgerTotals.available)}
            sub={`${bi("Credit", "জমা")} ${formatTaka(ledgerTotals.credit)} · ${bi("Due", "বাকি")} ${formatTaka(ledgerTotals.due)}`}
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
              {bi("Search member in ledger", "লেজারে সদস্য খুঁজুন")}
            </label>
            <input
              id="dashboard-ledger-search"
              type="search"
              placeholder={bi("Search member name...", "সদস্যের নাম লিখুন...")}
              value={ledgerSearch}
              onChange={(e) => setLedgerSearch(e.target.value)}
              className="w-full !pl-9 !min-h-[38px] !py-1.5 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label={bi("Filter ledger rows", "লেজার ফিল্টার")}>
            {(
              [
                { id: "ALL", label: bi("All", "সব") },
                { id: "DUE", label: bi("Due (−)", "বাকি (−)") },
                { id: "AVAILABLE", label: bi("Available (+)", "জমা আছে (+)") },
                { id: "FINE_DUE", label: bi("Has Fine", "জরিমানা আছে") },
                { id: "HAS_CARRY", label: bi("Prev. Carry", "আগের জের") },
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
                <th scope="col">{bi("Member", "সদস্য")}</th>
                <th scope="col" className="text-right">{bi("Prev. Carry", "আগের জের")}</th>
                <th scope="col" className="text-right">{bi("Deposited", "মোট জমা")}</th>
                <th scope="col" className="text-right">{bi("Total Expense", "মোট খরচ")}</th>
                <th scope="col" className="text-right">{bi("Available Balance", "বর্তমান ব্যালেন্স")}</th>
                <th scope="col" className="text-right">{bi("Ledger", "হিসাব")}</th>
              </tr>
            </thead>
            <tbody>
              {filteredLedgerRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8" style={{ color: "var(--text-secondary)" }}>
                    {loading
                      ? bi("Loading member ledger...", "লেজার লোড হচ্ছে...")
                      : data?.memberSummaries.length
                        ? bi("No members match the selected filter.", "ফিল্টার অনুযায়ী কোনো সদস্য পাওয়া যায়নি।")
                        : bi("No members yet.", "এখনো কোনো সদস্য নেই।")}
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
                          <StatusBadge variant="inactive" label={bi("Inactive", "নিষ্ক্রিয়")} />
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
                          {bi("incl.", "জরিমানাসহ")} {formatTaka(m.unpaidFinesInScope ?? 0)} {bi("fine", "")}
                        </div>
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
                              ? bi("Due", "বাকি")
                              : m.availableBalance === 0
                                ? bi("Settled", "সমান")
                                : bi("Available", "জমা আছে")
                          }
                        />
                      </div>
                    </td>
                    <td className="text-right">
                      <Link href={`/members/${m.id}`} className="btn btn-secondary btn-sm">
                        {bi("View", "দেখুন")}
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
                    {bi(
                      `Total (${filteredLedgerRows.length} member${filteredLedgerRows.length === 1 ? "" : "s"})`,
                      `মোট (${filteredLedgerRows.length} জন)`
                    )}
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
                {bi("Daily & Shared Expenses", "দৈনিক ও শেয়ার্ড খরচ")}
              </h2>
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                {bi("Date-wise mess spending breakdown", "তারিখ অনুযায়ী মেসের খরচের বিবরণ")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowTrendTable((v) => !v)}
              aria-pressed={showTrendTable}
              className="btn btn-secondary btn-sm"
            >
              <Table2 className="w-4 h-4" aria-hidden="true" />
              <span>
                {showTrendTable
                  ? bi("Show Chart", "চার্ট দেখুন")
                  : bi("Show Data Table", "টেবিল দেখুন")}
              </span>
            </button>
          </div>

          {loading ? (
            <div className="h-64 flex items-center justify-center text-sm" style={{ color: "var(--text-secondary)" }}>
              {bi("Loading chart...", "চার্ট লোড হচ্ছে...")}
            </div>
          ) : !data || data.expenseTrend.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm" style={{ color: "var(--text-secondary)" }}>
              {bi("No expenses recorded in this period yet.", "এই সময়কালে এখনো কোনো খরচ লিপিবদ্ধ হয়নি।")}
            </div>
          ) : showTrendTable ? (
            <div className="table-wrapper max-h-64 overflow-y-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">{bi("Date", "তারিখ")}</th>
                    <th scope="col" className="text-right">{bi("Daily", "দৈনিক")}</th>
                    <th scope="col" className="text-right">{bi("Shared", "শেয়ার্ড")}</th>
                    <th scope="col" className="text-right">{bi("Total", "মোট")}</th>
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
                    labelFormatter={(lbl) => `${bi("Date:", "তারিখ:")} ${lbl}`}
                  />
                  <Legend />
                  <Bar
                    dataKey="dailyExpense"
                    name={bi("Daily Member Spending", "দৈনিক সদস্য খরচ")}
                    fill="#047857"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="sharedExpense"
                    name={bi("Shared Mess Bills", "শেয়ার্ড মেস বিল")}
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
                {bi("Member-Wise Deposits vs Spending", "সদস্যভিত্তিক জমা বনাম খরচ")}
              </h2>
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                {bi("Compare each member's deposits and daily expenses", "প্রতিটি সদস্যের জমা ও দৈনিক খরচের তুলনা")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowMemberChartTable((v) => !v)}
              aria-pressed={showMemberChartTable}
              className="btn btn-secondary btn-sm"
            >
              <Table2 className="w-4 h-4" aria-hidden="true" />
              <span>
                {showMemberChartTable
                  ? bi("Show Chart", "চার্ট দেখুন")
                  : bi("Show Data Table", "টেবিল দেখুন")}
              </span>
            </button>
          </div>

          {loading ? (
            <div className="h-64 flex items-center justify-center text-sm" style={{ color: "var(--text-secondary)" }}>
              {bi("Loading chart...", "চার্ট লোড হচ্ছে...")}
            </div>
          ) : !data || data.memberChart.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm" style={{ color: "var(--text-secondary)" }}>
              {bi("Add members to view spending comparisons.", "তুলনা দেখতে আগে সদস্য যোগ করুন।")}
            </div>
          ) : showMemberChartTable ? (
            <div className="table-wrapper max-h-64 overflow-y-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">{bi("Member", "সদস্য")}</th>
                    <th scope="col" className="text-right">{bi("Deposited", "মোট জমা")}</th>
                    <th scope="col" className="text-right">{bi("Spent", "খরচ")}</th>
                    <th scope="col" className="text-right">{bi("Balance", "ব্যালেন্স")}</th>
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
                    name={bi("Deposited (৳)", "মোট জমা (৳)")}
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="spent"
                    name={bi("Daily Spent (৳)", "দৈনিক খরচ (৳)")}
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
            {bi("Recent Activity", "সাম্প্রতিক লেনদেন")}
          </h2>
          <Link href="/transactions" className="btn btn-secondary btn-sm">
            <span>{bi("Full Transaction History", "সব লেনদেন দেখুন")}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="table-wrapper" role="region" aria-labelledby="recent-tx-heading" tabIndex={0}>
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{bi("Date", "তারিখ")}</th>
                <th scope="col">{bi("Type", "ধরন")}</th>
                <th scope="col">{bi("Member / Account", "সদস্য / খাত")}</th>
                <th scope="col">{bi("Description", "বিবরণ")}</th>
                <th scope="col" className="text-right">{bi("Amount", "পরিমাণ")}</th>
              </tr>
            </thead>
            <tbody>
              {!data || data.recentTransactions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-8" style={{ color: "var(--text-secondary)" }}>
                    {loading
                      ? bi("Loading recent activity...", "সাম্প্রতিক লেনদেন লোড হচ্ছে...")
                      : bi("No recent transactions.", "সাম্প্রতিক কোনো লেনদেন নেই।")}
                  </td>
                </tr>
              ) : (
                data.recentTransactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="whitespace-nowrap">{formatDateDisplay(tx.date)}</td>
                    <td>
                      <StatusBadge
                        variant={tx.direction === "IN" ? "in" : "out"}
                        label={getTransactionTypeLabel(tx.type, tx.typeLabel, lang)}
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
