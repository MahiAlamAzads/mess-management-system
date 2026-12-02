"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Calendar, Phone } from "lucide-react";
import {
  PeriodOption,
  ScopeFilterValue,
  ScopeSelector,
  buildScopeQueryParams,
} from "@/components/ScopeSelector";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDateDisplay, formatDateTimeDisplay, formatTaka, getCurrentMonthISO } from "@/lib/money";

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
            <span>Back to Members</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {m ? m.fullName : "Member Ledger"}
            </h1>
            {m && (
              <StatusBadge
                variant={m.status === "ACTIVE" ? "active" : "inactive"}
                label={m.status === "ACTIVE" ? "Active" : "Inactive"}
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
                Joined {formatDateDisplay(m.joiningDate)}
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
            label="Ledger Period"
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
        <section className="card p-5 sm:p-6 space-y-5" aria-label="Member financial summary">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <SummaryTile
              label="Net Deposited"
              value={formatTaka(m.totalDeposited)}
              sub={
                m.totalRefunded > 0
                  ? `Deposited ${formatTaka(m.grossDeposited)} · Refunded ${formatTaka(m.totalRefunded)}`
                  : undefined
              }
              tone="positive"
            />
            <SummaryTile
              label="Total Expense"
              value={formatTaka(m.totalExpense ?? m.totalDailySpent)}
              sub={
                (m.unpaidFinesInScope ?? 0) > 0
                  ? `Daily ${formatTaka(m.totalDailySpent)} + Unpaid Fine ${formatTaka(m.unpaidFinesInScope ?? 0)}`
                  : "Daily spending"
              }
            />
            <SummaryTile
              label="Fine Outstanding"
              value={formatTaka(m.outstandingFines)}
              sub={`Assigned ${formatTaka(m.totalFines)} · Paid ${formatTaka(m.totalFinesPaid)}`}
              tone={m.outstandingFines > 0 ? "danger" : "neutral"}
            />
            <SummaryTile
              label="Available Balance"
              value={formatTaka(m.availableBalance)}
              sub={
                m.previousMonthCarry !== 0
                  ? `Includes prev. carry ${formatTaka(m.previousMonthCarry, { showSign: true })}`
                  : m.openingBalance !== 0
                    ? `Includes opening ${formatTaka(m.openingBalance, { showSign: true })}`
                    : "Current net balance"
              }
              tone={m.availableBalance < 0 ? "danger" : "accent"}
            />
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl text-sm"
            style={{ backgroundColor: "var(--bg-subtle)", color: "var(--text-secondary)" }}
          >
            <div className="tabular-nums">
              <strong style={{ color: "var(--text-primary)" }}>Calculation: </strong>
              {m.openingBalance !== 0
                ? `Opening (${formatTaka(m.openingBalance, { showSign: true })}) + `
                : ""}
              {formatTaka(m.totalDeposited)} − {formatTaka(m.totalDailySpent)} −{" "}
              {formatTaka(m.outstandingFines)} ={" "}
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
                Prev. Month Carry:{" "}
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
                Shared Mess Bills Paid by {m.fullName}:{" "}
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
            Fine History (জরিমানা)
          </h2>
          <div className="table-wrapper" role="region" aria-labelledby="member-fines-heading" tabIndex={0}>
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Reason</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="text-right">Fine</th>
                  <th scope="col" className="text-right">Paid</th>
                  <th scope="col" className="text-right">Remaining</th>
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
                            ? "Paid"
                            : f.status === "PARTIAL"
                              ? "Partial"
                              : "Unpaid"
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
            Complete Transaction History
          </h2>
          <select
            aria-label="Filter transactions by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="!min-h-[38px] !py-1.5 text-sm"
          >
            <option value="ALL">All Transaction Types</option>
            <option value="DEPOSIT">Deposits (জমা)</option>
            <option value="DEPOSIT_REFUND">Deposit Refunds (ফেরত)</option>
            <option value="DAILY_EXPENSE">Daily Expenses</option>
            <option value="FINE">Fines Assigned</option>
            <option value="FINE_PAYMENT">Fine Payments</option>
            <option value="SHARED_EXPENSE">Shared Expenses Paid</option>
          </select>
        </div>

        <div className="table-wrapper" role="region" aria-labelledby="member-tx-heading" tabIndex={0}>
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Type</th>
                <th scope="col">Description</th>
                <th scope="col">Method / Status</th>
                <th scope="col" className="text-right">Amount</th>
                <th scope="col" className="text-right">Running Balance</th>
                <th scope="col">Recorded</th>
              </tr>
            </thead>
            <tbody>
              {visibleTx.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8" style={{ color: "var(--text-secondary)" }}>
                    {loading ? "Loading member ledger..." : "No transactions found for this filter."}
                  </td>
                </tr>
              ) : (
                visibleTx.map((tx) => (
                  <tr key={tx.id}>
                    <td className="whitespace-nowrap">{formatDateDisplay(tx.date)}</td>
                    <td>
                      <StatusBadge
                        variant={tx.direction === "IN" ? "in" : "out"}
                        label={tx.typeLabel}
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
