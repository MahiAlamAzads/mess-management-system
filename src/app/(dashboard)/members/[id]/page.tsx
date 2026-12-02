"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Calendar, Phone } from "lucide-react";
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
  formatDateTimeDisplay,
  formatTaka,
  getCurrentMonthISO,
  getTransactionTypeLabel,
} from "@/lib/money";

interface MemberProfileResponse {
  member: {
    id: string;
    fullName: string;
    phone: string | null;
    joiningDate: string;
    status: "ACTIVE" | "INACTIVE";
    initialBalance: number;
    previousMonthCarry: number;
    openingBalance: number;
    grossDeposited: number;
    totalRefunded: number;
    totalDeposited: number;
    totalDailySpent: number;
    unpaidFinesInScope?: number;
    totalExpense?: number;
    totalFines: number;
    totalFinesPaid: number;
    outstandingFines: number;
    otherPaidByMember: number;
    availableBalance: number;
  };
  scope: { mode: string; label: string; startISO?: string; endISO?: string };
  transactions: Array<{
    id: string;
    type: string;
    typeLabel: string;
    amount: number;
    direction: "IN" | "OUT" | "NEUTRAL";
    date: string;
    description: string;
    categoryOrMethod: string;
    createdAt: string;
    runningBalance: number | null;
  }>;
  fines: Array<{
    id: string;
    amount: number;
    paidAmount: number;
    remainingAmount: number;
    reason: string;
    date: string;
    status: "UNPAID" | "PARTIAL" | "PAID";
  }>;
  periods: PeriodOption[];
}

export default function MemberProfilePage() {
  const { lang, bi } = useLang();
  const params = useParams<{ id: string }>();
  const memberId = params.id;

  const [data, setData] = useState<MemberProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [scopeFilter, setScopeFilter] = useState<ScopeFilterValue>({
    mode: "all",
    periodId: "",
    month: getCurrentMonthISO(),
  });

  const loadProfile = useCallback(
    async (filter: ScopeFilterValue) => {
      setLoading(true);
      setError(null);
      try {
        const qs = buildScopeQueryParams(filter).toString();
        const res = await fetch(`/api/members/${memberId}?${qs}`);
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || "Member not found.");
          return;
        }
        setData(json);
      } catch {
        setError("Network error while loading member ledger.");
      } finally {
        setLoading(false);
      }
    },
    [memberId]
  );

  useEffect(() => {
    loadProfile(scopeFilter);
  }, [scopeFilter, loadProfile]);

  const m = data?.member;
  const visibleTx =
    data?.transactions.filter((t) => typeFilter === "ALL" || t.type === typeFilter) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/members"
            className="inline-flex items-center gap-1.5 text-sm font-semibold hover:underline"
            style={{ color: "var(--accent-text)" }}
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{bi("Back to Members", "সদস্য তালিকায় ফিরুন")}</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {m ? m.fullName : bi("Member Ledger", "সদস্য হিসাব")}
            </h1>
            {m && (
              <StatusBadge
                variant={m.status === "ACTIVE" ? "active" : "inactive"}
                label={
                  m.status === "ACTIVE"
                    ? bi("Active", "সক্রিয়")
                    : bi("Inactive", "নিষ্ক্রিয়")
                }
              />
            )}
          </div>
          {m && (
            <div
              className="flex flex-wrap items-center gap-4 text-sm"
              style={{ color: "var(--text-secondary)" }}
            >
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4" aria-hidden="true" />
                {bi("Joined", "যোগদান")} {formatDateDisplay(m.joiningDate)}
              </span>
              {m.phone && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-4 h-4" aria-hidden="true" />
                  {m.phone}
                </span>
              )}
            </div>
          )}
        </div>

        {data && (
          <ScopeSelector
            value={scopeFilter}
            onChange={setScopeFilter}
            periods={data.periods}
            label={bi("Ledger Period", "হিসাবের সময়কাল")}
          />
        )}
      </div>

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

      {/* Prominent Member Balance Ledger Card */}
      {m && (
        <section className="card p-5 sm:p-6 space-y-5" aria-label={bi("Member financial summary", "সদস্যের আর্থিক সারসংক্ষেপ")}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <SummaryTile
              label={bi("Net Deposited", "নিট জমা")}
              value={formatTaka(m.totalDeposited)}
              sub={
                m.totalRefunded > 0
                  ? `${bi("Deposited", "জমা")} ${formatTaka(m.grossDeposited)} · ${bi("Refunded", "ফেরত")} ${formatTaka(m.totalRefunded)}`
                  : undefined
              }
              tone="positive"
            />
            <SummaryTile
              label={bi("Total Expense", "মোট খরচ")}
              value={formatTaka(m.totalExpense ?? m.totalDailySpent)}
              sub={
                (m.unpaidFinesInScope ?? 0) > 0
                  ? `${bi("Daily", "দৈনিক")} ${formatTaka(m.totalDailySpent)} + ${bi("Unpaid Fine", "বাকি জরিমানা")} ${formatTaka(m.unpaidFinesInScope ?? 0)}`
                  : bi("Daily spending", "দৈনিক খরচ")
              }
            />
            <SummaryTile
              label={bi("Fine Outstanding", "বাকি জরিমানা")}
              value={formatTaka(m.outstandingFines)}
              sub={`${bi("Assigned", "ধার্য")} ${formatTaka(m.totalFines)} · ${bi("Paid", "পরিশোধ")} ${formatTaka(m.totalFinesPaid)}`}
              tone={m.outstandingFines > 0 ? "danger" : "neutral"}
            />
            <SummaryTile
              label={bi("Available Balance", "বর্তমান ব্যালেন্স")}
              value={formatTaka(m.availableBalance)}
              sub={
                m.previousMonthCarry !== 0
                  ? `${bi("Includes prev. carry", "আগের জেরসহ")} ${formatTaka(m.previousMonthCarry, { showSign: true })}`
                  : m.openingBalance !== 0
                    ? `${bi("Includes opening", "প্রারম্ভিকসহ")} ${formatTaka(m.openingBalance, { showSign: true })}`
                    : bi("Current net balance", "বর্তমান নিট ব্যালেন্স")
              }
              tone={m.availableBalance < 0 ? "danger" : "accent"}
            />
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl text-sm"
            style={{ backgroundColor: "var(--bg-subtle)", color: "var(--text-secondary)" }}
          >
            <div className="tabular-nums">
              <strong style={{ color: "var(--text-primary)" }}>
                {bi("Calculation:", "হিসাব:")}{" "}
              </strong>
              {m.openingBalance !== 0
                ? `${bi("Opening", "জের")} (${formatTaka(m.openingBalance, { showSign: true })}) + `
                : ""}
              {formatTaka(m.totalDeposited)} − {formatTaka(m.totalExpense ?? m.totalDailySpent)} ={" "}
              <strong
                style={{
                  color:
                    m.availableBalance < 0 ? "var(--danger)" : "var(--accent-text)",
                }}
              >
                {formatTaka(m.availableBalance)}
              </strong>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <span>
                {bi("Prev. Month Carry:", "আগের মাসের জের:")}{" "}
                <strong
                  className="tabular-nums"
                  style={{
                    color:
                      m.previousMonthCarry < 0
                        ? "var(--danger)"
                        : m.previousMonthCarry > 0
                          ? "var(--accent-text)"
                          : "var(--text-primary)",
                  }}
                >
                  {formatTaka(m.previousMonthCarry, { showSign: true })}
                </strong>
              </span>
              <span>
                {bi(
                  `Shared Mess Bills Paid by ${m.fullName}:`,
                  `${m.fullName} কর্তৃক পরিশোধিত শেয়ার্ড বিল:`
                )}{" "}
                <strong className="tabular-nums" style={{ color: "var(--text-primary)" }}>
                  {formatTaka(m.otherPaidByMember)}
                </strong>
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Fine History */}
      {data && data.fines.length > 0 && (
        <section className="space-y-3" aria-labelledby="member-fines-heading">
          <h2 id="member-fines-heading" className="text-lg font-bold">
            {bi("Fine History (জরিমানা)", "জরিমানার ইতিহাস")}
          </h2>
          <div className="table-wrapper" role="region" aria-labelledby="member-fines-heading" tabIndex={0}>
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">{bi("Date", "তারিখ")}</th>
                  <th scope="col">{bi("Reason", "কারণ")}</th>
                  <th scope="col">{bi("Status", "অবস্থা")}</th>
                  <th scope="col" className="text-right">{bi("Fine", "জরিমানা")}</th>
                  <th scope="col" className="text-right">{bi("Paid", "পরিশোধ")}</th>
                  <th scope="col" className="text-right">{bi("Remaining", "বাকি")}</th>
                </tr>
              </thead>
              <tbody>
                {data.fines.map((f) => (
                  <tr key={f.id}>
                    <td className="whitespace-nowrap">{formatDateDisplay(f.date)}</td>
                    <td className="font-medium">{f.reason}</td>
                    <td>
                      <StatusBadge
                        variant={
                          f.status === "PAID"
                            ? "paid"
                            : f.status === "PARTIAL"
                              ? "partial"
                              : "unpaid"
                        }
                        label={
                          f.status === "PAID"
                            ? bi("Paid", "পরিশোধিত")
                            : f.status === "PARTIAL"
                              ? bi("Partial", "আংশিক")
                              : bi("Unpaid", "বাকি")
                        }
                      />
                    </td>
                    <td className="text-right tabular-nums">{formatTaka(f.amount)}</td>
                    <td className="text-right tabular-nums">{formatTaka(f.paidAmount)}</td>
                    <td className="text-right font-bold tabular-nums">
                      {formatTaka(f.remainingAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Complete Member Transaction Ledger */}
      <section className="space-y-3" aria-labelledby="member-tx-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="member-tx-heading" className="text-lg font-bold">
            {bi("Complete Transaction History", "সম্পূর্ণ লেনদেনের ইতিহাস")}
          </h2>
          <select
            aria-label={bi("Filter transactions by type", "লেনদেনের ধরন ফিল্টার")}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="!min-h-[38px] !py-1.5 text-sm"
          >
            <option value="ALL">{bi("All Transaction Types", "সব ধরনের লেনদেন")}</option>
            <option value="DEPOSIT">{bi("Deposits (জমা)", "টাকা জমা")}</option>
            <option value="DEPOSIT_REFUND">{bi("Deposit Refunds (ফেরত)", "টাকা ফেরত")}</option>
            <option value="DAILY_EXPENSE">{bi("Daily Expenses", "দৈনিক খরচ")}</option>
            <option value="FINE">{bi("Fines Assigned", "ধার্য জরিমানা")}</option>
            <option value="FINE_PAYMENT">{bi("Fine Payments", "জরিমানা পরিশোধ")}</option>
            <option value="SHARED_EXPENSE">{bi("Shared Expenses Paid", "শেয়ার্ড খরচ")}</option>
          </select>
        </div>

        <div className="table-wrapper" role="region" aria-labelledby="member-tx-heading" tabIndex={0}>
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{bi("Date", "তারিখ")}</th>
                <th scope="col">{bi("Type", "ধরন")}</th>
                <th scope="col">{bi("Description", "বিবরণ")}</th>
                <th scope="col">{bi("Method / Status", "মাধ্যম / অবস্থা")}</th>
                <th scope="col" className="text-right">{bi("Amount", "পরিমাণ")}</th>
                <th scope="col" className="text-right">{bi("Running Balance", "চলমান ব্যালেন্স")}</th>
                <th scope="col">{bi("Recorded", "লিপিবদ্ধ সময়")}</th>
              </tr>
            </thead>
            <tbody>
              {visibleTx.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8" style={{ color: "var(--text-secondary)" }}>
                    {loading
                      ? bi("Loading member ledger...", "সদস্যের হিসাব লোড হচ্ছে...")
                      : bi("No transactions found for this filter.", "এই ফিল্টারে কোনো লেনদেন পাওয়া যায়নি।")}
                  </td>
                </tr>
              ) : (
                visibleTx.map((tx) => (
                  <tr key={tx.id}>
                    <td className="whitespace-nowrap">{formatDateDisplay(tx.date)}</td>
                    <td>
                      <StatusBadge
                        variant={tx.direction === "IN" ? "in" : "out"}
                        label={getTransactionTypeLabel(tx.type, tx.typeLabel, lang)}
                      />
                    </td>
                    <td>{tx.description}</td>
                    <td style={{ color: "var(--text-secondary)" }}>{tx.categoryOrMethod}</td>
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
                    <td className="text-right font-semibold tabular-nums whitespace-nowrap">
                      {tx.runningBalance !== null ? formatTaka(tx.runningBalance) : "—"}
                    </td>
                    <td className="text-xs whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
                      {formatDateTimeDisplay(tx.createdAt)}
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

function SummaryTile({
  label,
  value,
  sub,
  tone = "neutral",
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "neutral" | "positive" | "danger" | "accent";
}) {
  const isAccent = tone === "accent";
  return (
    <div
      className="p-4 rounded-xl border"
      style={{
        backgroundColor: isAccent ? "var(--accent-soft)" : "var(--bg-subtle)",
        borderColor: isAccent ? "var(--accent)" : "var(--border-default)",
      }}
    >
      <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-secondary)" }}>
        {label}
      </div>
      <div
        className="text-2xl font-extrabold mt-1 tabular-nums"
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
      {sub && (
        <div className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
          {sub}
        </div>
      )}
    </div>
  );
}
