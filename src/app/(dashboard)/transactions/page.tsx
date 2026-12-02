"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RotateCcw, Search } from "lucide-react";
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
} from "@/lib/money";

interface TransactionRow {
  id: string;
  type: string;
  typeLabel: string;
  memberId: string | null;
  memberName: string;
  amount: number;
  direction: "IN" | "OUT" | "NEUTRAL";
  date: string;
  description: string;
  categoryOrMethod: string;
  createdAt: string;
}

interface TransactionsResponse {
  summary: {
    count: number;
    totalIn: number;
    totalOut: number;
  };
  transactions: TransactionRow[];
  members: Array<{ id: string; fullName: string }>;
  periods: PeriodOption[];
}

export default function TransactionsPage() {
  const { bi } = useLang();
  const [data, setData] = useState<TransactionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [scopeFilter, setScopeFilter] = useState<ScopeFilterValue>({
    mode: "all",
    periodId: "",
    month: getCurrentMonthISO(),
  });
  const [exactDate, setExactDate] = useState("");
  const [memberId, setMemberId] = useState("");
  const [txType, setTxType] = useState("ALL");
  const [search, setSearch] = useState("");

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = exactDate
        ? new URLSearchParams({ date: exactDate })
        : buildScopeQueryParams(scopeFilter);
      if (memberId) params.set("memberId", memberId);
      if (txType && txType !== "ALL") params.set("type", txType);
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(`/api/transactions?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to load transactions.");
        return;
      }
      setData(json);
    } catch {
      setError("Network error while loading transaction history.");
    } finally {
      setLoading(false);
    }
  }, [scopeFilter, exactDate, memberId, txType, search]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadTransactions();
    }, 150);
    return () => clearTimeout(t);
  }, [loadTransactions]);

  const resetFilters = () => {
    setScopeFilter({ mode: "all", periodId: "", month: getCurrentMonthISO() });
    setExactDate("");
    setMemberId("");
    setTxType("ALL");
    setSearch("");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
          {bi("Transaction History", "লেনদেনের ইতিহাস")}
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
          {bi(
            "Centralized ledger of every daily expense, deposit, fine, fine payment, shared bill, and income entry.",
            "প্রতিটি দৈনিক খরচ, জমা, ফেরত, জরিমানা, শেয়ার্ড বিল ও আয়ের পূর্ণাঙ্গ তালিকা।"
          )}
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase" style={{ color: "var(--text-secondary)" }}>
            Matching Transactions
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums">
            {data?.summary.count ?? 0}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase" style={{ color: "var(--text-secondary)" }}>
            Total Inflows (Deposits, Payments, Income)
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums" style={{ color: "var(--accent-text)" }}>
            +{formatTaka(data?.summary.totalIn ?? 0)}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase" style={{ color: "var(--text-secondary)" }}>
            Total Outflows & Charges (Expenses, Fines)
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums" style={{ color: "var(--danger)" }}>
            −{formatTaka(data?.summary.totalOut ?? 0)}
          </div>
        </div>
      </div>

      {/* Filter Panel */}
      <search>
        <div className="card p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {data && !exactDate && (
              <ScopeSelector
                value={scopeFilter}
                onChange={setScopeFilter}
                periods={data.periods}
              />
            )}

            <div className="flex items-center gap-2">
              <label htmlFor="tx-exact-date" className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                Exact Date:
              </label>
              <input
                id="tx-exact-date"
                type="date"
                value={exactDate}
                onChange={(e) => setExactDate(e.target.value)}
                className="!min-h-[40px] !py-1.5 text-sm"
              />
            </div>

            <button
              type="button"
              onClick={resetFilters}
              className="btn btn-ghost btn-sm ml-auto"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Reset Filters</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="relative">
              <Search
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: "var(--text-muted)" }}
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search transactions"
                placeholder="Search member or description..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full !pl-9 !min-h-[42px] text-sm"
              />
            </div>

            <select
              aria-label="Filter by member"
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="!min-h-[42px] text-sm"
            >
              <option value="">All Members</option>
              {data?.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by transaction type"
              value={txType}
              onChange={(e) => setTxType(e.target.value)}
              className="!min-h-[42px] text-sm"
            >
              <option value="ALL">All Transaction Types</option>
              <option value="EXPENSE">All Expenses (Daily + Shared)</option>
              <option value="DAILY_EXPENSE">Daily Member Expenses</option>
              <option value="SHARED_EXPENSE">Shared Mess Expenses</option>
              <option value="DEPOSIT">Deposits (টাকা জমা)</option>
              <option value="DEPOSIT_REFUND">Deposit Refunds (টাকা ফেরত)</option>
              <option value="FINE_ALL">Fines & Fine Payments</option>
              <option value="FINE">Fines Assigned (জরিমানা)</option>
              <option value="FINE_PAYMENT">Fine Payments</option>
              <option value="OTHER_INCOME">Other Income</option>
            </select>
          </div>
        </div>
      </search>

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

      {/* Centralized Table */}
      <div className="table-wrapper" role="region" aria-label="Centralized transaction ledger" tabIndex={0}>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Type</th>
              <th scope="col">Member</th>
              <th scope="col">Description</th>
              <th scope="col">Category / Method</th>
              <th scope="col" className="text-right">Amount</th>
              <th scope="col">Created At</th>
            </tr>
          </thead>
          <tbody>
            {!data || data.transactions.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-10" style={{ color: "var(--text-secondary)" }}>
                  {loading ? "Loading transaction history..." : "No transactions match your filters."}
                </td>
              </tr>
            ) : (
              data.transactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="whitespace-nowrap font-medium">
                    {formatDateDisplay(tx.date)}
                  </td>
                  <td>
                    <StatusBadge
                      variant={tx.direction === "IN" ? "in" : "out"}
                      label={tx.typeLabel}
                    />
                  </td>
                  <th scope="row" className="font-semibold">
                    {tx.memberId ? (
                      <Link
                        href={`/members/${tx.memberId}`}
                        className="hover:underline"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {tx.memberName}
                      </Link>
                    ) : (
                      tx.memberName
                    )}
                  </th>
                  <td style={{ color: "var(--text-secondary)" }}>{tx.description}</td>
                  <td className="whitespace-nowrap" style={{ color: "var(--text-secondary)" }}>
                    {tx.categoryOrMethod}
                  </td>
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
                  <td className="text-xs whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
                    {formatDateTimeDisplay(tx.createdAt)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
