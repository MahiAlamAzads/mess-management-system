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
  getTransactionTypeLabel,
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
  const { lang, bi } = useLang();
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
            {bi("Matching Transactions", "মোট লেনদেন")}
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums">
            {data?.summary.count ?? 0}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase" style={{ color: "var(--text-secondary)" }}>
            {bi("Total Inflows (Deposits, Payments, Income)", "মোট জমা ও আয়")}
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums" style={{ color: "var(--accent-text)" }}>
            +{formatTaka(data?.summary.totalIn ?? 0)}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase" style={{ color: "var(--text-secondary)" }}>
            {bi("Total Outflows & Charges (Expenses, Fines)", "মোট খরচ ও চার্জ")}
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
                {bi("Exact Date:", "নির্দিষ্ট তারিখ:")}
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
              <span>{bi("Reset Filters", "ফিল্টার রিসেট")}</span>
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
                aria-label={bi("Search transactions", "লেনদেন খুঁজুন")}
                placeholder={bi(
                  "Search member or description...",
                  "সদস্য বা বিবরণ খুঁজুন..."
                )}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full !pl-9 !min-h-[42px] text-sm"
              />
            </div>

            <select
              aria-label={bi("Filter by member", "সদস্য অনুযায়ী ফিল্টার")}
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="!min-h-[42px] text-sm"
            >
              <option value="">{bi("All Members", "সব সদস্য")}</option>
              {data?.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName}
                </option>
              ))}
            </select>

            <select
              aria-label={bi("Filter by transaction type", "লেনদেনের ধরন ফিল্টার")}
              value={txType}
              onChange={(e) => setTxType(e.target.value)}
              className="!min-h-[42px] text-sm"
            >
              <option value="ALL">{bi("All Transaction Types", "সব ধরনের লেনদেন")}</option>
              <option value="EXPENSE">{bi("All Expenses (Daily + Shared)", "সব খরচ (দৈনিক + শেয়ার্ড)")}</option>
              <option value="DAILY_EXPENSE">{bi("Daily Member Expenses", "সদস্যদের দৈনিক খরচ")}</option>
              <option value="SHARED_EXPENSE">{bi("Shared Mess Expenses", "শেয়ার্ড মেস খরচ")}</option>
              <option value="DEPOSIT">{bi("Deposits (টাকা জমা)", "টাকা জমা")}</option>
              <option value="DEPOSIT_REFUND">{bi("Deposit Refunds (টাকা ফেরত)", "টাকা ফেরত")}</option>
              <option value="FINE_ALL">{bi("Fines & Fine Payments", "জরিমানা ও পরিশোধ")}</option>
              <option value="FINE">{bi("Fines Assigned (জরিমানা)", "ধার্য জরিমানা")}</option>
              <option value="FINE_PAYMENT">{bi("Fine Payments", "জরিমানা পরিশোধ")}</option>
              <option value="OTHER_INCOME">{bi("Other Income", "অন্যান্য আয়")}</option>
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
      <div className="table-wrapper" role="region" aria-label={bi("Centralized transaction ledger", "সমন্বিত লেনদেনের খাতা")} tabIndex={0}>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">{bi("Date", "তারিখ")}</th>
              <th scope="col">{bi("Type", "ধরন")}</th>
              <th scope="col">{bi("Member", "সদস্য")}</th>
              <th scope="col">{bi("Description", "বিবরণ")}</th>
              <th scope="col">{bi("Category / Method", "ক্যাটাগরি / মাধ্যম")}</th>
              <th scope="col" className="text-right">{bi("Amount", "পরিমাণ")}</th>
              <th scope="col">{bi("Created At", "লিপিবদ্ধ সময়")}</th>
            </tr>
          </thead>
          <tbody>
            {!data || data.transactions.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-10" style={{ color: "var(--text-secondary)" }}>
                  {loading
                    ? bi("Loading transaction history...", "লেনদেনের ইতিহাস লোড হচ্ছে...")
                    : bi("No transactions match your filters.", "ফিল্টার অনুযায়ী কোনো লেনদেন পাওয়া যায়নি।")}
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
                      label={getTransactionTypeLabel(tx.type, tx.typeLabel, lang)}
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
