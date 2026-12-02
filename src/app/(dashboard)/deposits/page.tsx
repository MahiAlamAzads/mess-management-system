"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useLang } from "@/components/LanguageProvider";
import { ModalDialog } from "@/components/ModalDialog";
import {
  PeriodOption,
  ScopeFilterValue,
  ScopeSelector,
  buildScopeQueryParams,
} from "@/components/ScopeSelector";
import { StatusBadge } from "@/components/StatusBadge";
import { FeedbackMessage, ToastBanner } from "@/components/ToastBanner";
import {
  PAYMENT_METHOD_LABELS,
  formatDateDisplay,
  formatTaka,
  getCurrentMonthISO,
  getPaymentMethodLabel,
  getTodayISO,
} from "@/lib/money";

interface DepositItem {
  id: string;
  memberId: string;
  memberName: string;
  type: "DEPOSIT" | "REFUND";
  amount: number;
  date: string;
  paymentMethod: string;
  reference: string | null;
  description: string | null;
  createdAt: string;
}

interface DepositsResponse {
  totalGrossDeposits: number;
  totalRefunds: number;
  totalDeposits: number;
  deposits: DepositItem[];
  memberTotals: Array<{
    memberId: string;
    memberName: string;
    gross: number;
    refunded: number;
    total: number;
    count: number;
  }>;
  members: Array<{
    id: string;
    fullName: string;
    status: string;
    totalDeposited: number;
    availableBalance: number;
  }>;
  periods: PeriodOption[];
}

export default function DepositsPage() {
  const { lang, bi } = useLang();
  const [data, setData] = useState<DepositsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const [scopeFilter, setScopeFilter] = useState<ScopeFilterValue>({
    mode: "all",
    periodId: "",
    month: getCurrentMonthISO(),
  });
  const [memberFilter, setMemberFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState<"" | "DEPOSIT" | "REFUND">("");

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DepositItem | null>(null);
  const [txType, setTxType] = useState<"DEPOSIT" | "REFUND">("DEPOSIT");
  const [memberId, setMemberId] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(getTodayISO());
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [reference, setReference] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  // Delete confirmation
  const [deletingItem, setDeletingItem] = useState<DepositItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDeposits = useCallback(async () => {
    setLoading(true);
    try {
      const params = buildScopeQueryParams(scopeFilter);
      if (memberFilter) params.set("memberId", memberFilter);
      if (methodFilter) params.set("paymentMethod", methodFilter);
      if (typeFilter) params.set("type", typeFilter);
      const res = await fetch(`/api/deposits?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "Failed to load deposits." });
        return;
      }
      setData(json);
    } catch {
      setFeedback({ type: "error", text: "Network error while loading deposits." });
    } finally {
      setLoading(false);
    }
  }, [scopeFilter, memberFilter, methodFilter, typeFilter]);

  useEffect(() => {
    loadDeposits();
  }, [loadDeposits]);

  const openAdd = (defaultType: "DEPOSIT" | "REFUND", preselectedMemberId?: string) => {
    setEditing(null);
    setTxType(defaultType);
    const firstActive = data?.members.find((m) => m.status === "ACTIVE") ?? data?.members[0];
    setMemberId(preselectedMemberId ?? firstActive?.id ?? "");
    setAmount("");
    setDate(getTodayISO());
    setPaymentMethod("CASH");
    setReference("");
    setDescription("");
    setModalOpen(true);
  };

  const selectedMemberInfo = data?.members.find((m) => m.id === memberId) ?? null;
  const parsedAmount = Number(amount);
  const validPositiveAmount = Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0;

  const openEdit = (d: DepositItem) => {
    setEditing(d);
    setTxType(d.type);
    setMemberId(d.memberId);
    setAmount(String(d.amount));
    setDate(d.date);
    setPaymentMethod(d.paymentMethod);
    setReference(d.reference ?? "");
    setDescription(d.description ?? "");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const url = editing ? `/api/deposits/${editing.id}` : "/api/deposits";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberId,
          type: txType,
          amount: Number(amount),
          date,
          paymentMethod,
          reference,
          description,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "Failed to save record." });
        return;
      }
      setModalOpen(false);
      setFeedback({
        type: "success",
        text: editing
          ? bi("Record updated and balances recalculated.", "রেকর্ড আপডেট এবং ব্যালেন্স পুনরায় হিসাব হয়েছে।")
          : txType === "REFUND"
            ? bi(
                `Refund of ${formatTaka(Number(amount))} recorded (deducted from member balance & mess fund).`,
                `${formatTaka(Number(amount))} টাকা ফেরত লিপিবদ্ধ হয়েছে (সদস্যের ব্যালেন্স ও মেস ফান্ড থেকে বাদ গেছে)।`
              )
            : bi(
                `Deposit of ${formatTaka(Number(amount))} recorded successfully.`,
                `${formatTaka(Number(amount))} টাকা জমা সফলভাবে লিপিবদ্ধ হয়েছে।`
              ),
      });
      await loadDeposits();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingItem) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/deposits/${deletingItem.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = await res.json();
        setFeedback({
          type: "error",
          text: json.error || bi("Failed to delete record.", "রেকর্ড মুছে ফেলা যায়নি।"),
        });
        return;
      }
      setDeletingItem(null);
      setFeedback({
        type: "success",
        text: bi("Record deleted and balances recalculated.", "রেকর্ড মুছে ফেলা হয়েছে এবং ব্যালেন্স আপডেট হয়েছে।"),
      });
      await loadDeposits();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {bi("Deposits & Refunds (টাকা জমা / ফেরত)", "টাকা জমা ও ফেরত")}
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            {bi(
              "Record member deposits into the mess fund or cash/mobile refunds returned to a member.",
              "মেস ফান্ডে সদস্যদের টাকা জমা এবং যেকোনো আংশিক বা পূর্ণ টাকা ফেরতের হিসাব রাখুন।"
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openAdd("DEPOSIT")}
            className="btn btn-primary"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{bi("Add Deposit (জমা)", "টাকা জমা দিন")}</span>
          </button>
          <button
            type="button"
            onClick={() => openAdd("REFUND")}
            className="btn btn-secondary"
          >
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            <span>{bi("Record Refund (ফেরত)", "টাকা ফেরত দিন")}</span>
          </button>
        </div>
      </div>

      <ToastBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase" style={{ color: "var(--text-secondary)" }}>
            {bi("Total Deposited (টাকা জমা)", "মোট টাকা জমা")}
          </div>
          <div
            className="text-2xl font-extrabold mt-1 tabular-nums"
            style={{ color: "var(--accent-text)" }}
          >
            +{formatTaka(data?.totalGrossDeposits ?? 0)}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase" style={{ color: "var(--text-secondary)" }}>
            {bi("Total Refunded (টাকা ফেরত)", "মোট টাকা ফেরত")}
          </div>
          <div
            className="text-2xl font-extrabold mt-1 tabular-nums"
            style={{
              color:
                (data?.totalRefunds ?? 0) > 0 ? "var(--danger)" : "var(--text-primary)",
            }}
          >
            {(data?.totalRefunds ?? 0) > 0
              ? `−${formatTaka(data?.totalRefunds ?? 0)}`
              : formatTaka(0)}
          </div>
        </div>
        <div
          className="card p-4 flex items-center justify-between gap-3"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
          }}
        >
          <div>
            <div className="text-xs font-semibold uppercase" style={{ color: "var(--accent-text)" }}>
              {bi("Net Deposits", "নিট জমা")}
            </div>
            <div
              className="text-2xl font-extrabold mt-1 tabular-nums"
              style={{ color: "var(--accent-text)" }}
            >
              {formatTaka(data?.totalDeposits ?? 0)}
            </div>
          </div>
          <Wallet className="w-6 h-6 shrink-0" style={{ color: "var(--accent-text)" }} aria-hidden="true" />
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {data && (
          <ScopeSelector
            value={scopeFilter}
            onChange={setScopeFilter}
            periods={data.periods}
          />
        )}
        <select
          aria-label={bi("Filter by deposit or refund type", "জমা বা ফেরত ফিল্টার")}
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as "" | "DEPOSIT" | "REFUND")}
          className="!min-h-[42px] text-sm"
        >
          <option value="">{bi("Deposits & Refunds", "জমা ও ফেরত সব")}</option>
          <option value="DEPOSIT">{bi("Deposits Only (জমা)", "শুধু টাকা জমা")}</option>
          <option value="REFUND">{bi("Refunds Only (ফেরত)", "শুধু টাকা ফেরত")}</option>
        </select>
        <select
          aria-label={bi("Filter deposits by member", "সদস্য অনুযায়ী ফিল্টার")}
          value={memberFilter}
          onChange={(e) => setMemberFilter(e.target.value)}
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
          aria-label={bi("Filter deposits by payment method", "পেমেন্ট মাধ্যম ফিল্টার")}
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="!min-h-[42px] text-sm"
        >
          <option value="">{bi("All Methods", "সব মাধ্যম")}</option>
          {Object.keys(PAYMENT_METHOD_LABELS).map((k) => (
            <option key={k} value={k}>
              {getPaymentMethodLabel(k, lang)}
            </option>
          ))}
        </select>
      </div>

      {/* Member-wise Net Deposit Summary */}
      {data && data.memberTotals.length > 0 && (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" aria-label={bi("Member-wise deposit totals", "সদস্যভিত্তিক মোট জমা")}>
          {data.memberTotals.map((mt) => (
            <div key={mt.memberId} className="card p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-bold text-sm truncate">{mt.memberName}</div>
                <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  {mt.refunded > 0
                    ? `${bi("Deposited", "জমা")} ${formatTaka(mt.gross)} · ${bi("Refunded", "ফেরত")} ${formatTaka(mt.refunded)}`
                    : bi(
                        `${mt.count} record${mt.count === 1 ? "" : "s"}`,
                        `${mt.count}টি রেকর্ড`
                      )}
                </div>
              </div>
              <div
                className="text-lg font-extrabold tabular-nums shrink-0"
                style={{
                  color: mt.total < 0 ? "var(--danger)" : "var(--accent-text)",
                }}
              >
                {formatTaka(mt.total)}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* History Table */}
      <div className="table-wrapper" role="region" aria-label={bi("Deposit and refund history", "জমা ও ফেরতের ইতিহাস")} tabIndex={0}>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">{bi("Date", "তারিখ")}</th>
              <th scope="col">{bi("Type", "ধরন")}</th>
              <th scope="col">{bi("Member", "সদস্য")}</th>
              <th scope="col">{bi("Method", "মাধ্যম")}</th>
              <th scope="col">{bi("Reference / Note", "রেফারেন্স / নোট")}</th>
              <th scope="col" className="text-right">{bi("Amount", "পরিমাণ")}</th>
              <th scope="col" className="text-right">{bi("Actions", "অ্যাকশন")}</th>
            </tr>
          </thead>
          <tbody>
            {!data || data.deposits.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-8" style={{ color: "var(--text-secondary)" }}>
                  {loading
                    ? bi("Loading records...", "তথ্য লোড হচ্ছে...")
                    : bi(
                        "No deposits or refunds recorded for this filter.",
                        "এই ফিল্টারে কোনো জমা বা ফেরত পাওয়া যায়নি।"
                      )}
                </td>
              </tr>
            ) : (
              data.deposits.map((d) => {
                const isRefund = d.type === "REFUND";
                return (
                  <tr key={d.id}>
                    <td className="whitespace-nowrap">{formatDateDisplay(d.date)}</td>
                    <td>
                      <StatusBadge
                        variant={isRefund ? "out" : "in"}
                        label={
                          isRefund
                            ? bi("Refund (ফেরত)", "টাকা ফেরত")
                            : bi("Deposit (জমা)", "টাকা জমা")
                        }
                      />
                    </td>
                    <th scope="row" className="font-semibold">{d.memberName}</th>
                    <td>
                      <span
                        className="inline-block px-2.5 py-0.5 rounded-md text-xs font-semibold border"
                        style={{
                          backgroundColor: "var(--bg-subtle)",
                          borderColor: "var(--border-default)",
                        }}
                      >
                        {getPaymentMethodLabel(d.paymentMethod, lang)}
                      </span>
                    </td>
                    <td style={{ color: "var(--text-secondary)" }}>
                      {[d.description, d.reference ? `${bi("Ref:", "রেফ:")} ${d.reference}` : ""]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </td>
                    <td
                      className="text-right font-bold tabular-nums whitespace-nowrap"
                      style={{
                        color: isRefund ? "var(--danger)" : "var(--accent-text)",
                      }}
                    >
                      {isRefund ? "−" : "+"}
                      {formatTaka(d.amount)}
                    </td>
                    <td className="text-right">
                      <div className="inline-flex items-center gap-1">
                        {!isRefund && (
                          <button
                            type="button"
                            onClick={() => openAdd("REFUND", d.memberId)}
                            className="btn btn-secondary btn-sm"
                            aria-label={bi(`Record refund for ${d.memberName}`, `${d.memberName}-কে টাকা ফেরত দিন`)}
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{bi("Refund", "ফেরত")}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(d)}
                          className="btn btn-secondary btn-sm"
                          aria-label={bi(`Edit ${isRefund ? "refund" : "deposit"} for ${d.memberName}`, `${d.memberName}-এর রেকর্ড সম্পাদনা`)}
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{bi("Edit", "সম্পাদনা")}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingItem(d)}
                          className="btn btn-ghost btn-sm"
                          style={{ color: "var(--danger)" }}
                          aria-label={bi(`Delete ${isRefund ? "refund" : "deposit"} for ${d.memberName}`, `${d.memberName}-এর রেকর্ড মুছুন`)}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing
            ? bi("Edit Deposit / Refund", "জমা / ফেরত সম্পাদনা")
            : txType === "REFUND"
              ? bi("Record Deposit Refund (টাকা ফেরত)", "টাকা ফেরত এন্ট্রি")
              : bi("Add Member Deposit (টাকা জমা)", "সদস্যের টাকা জমা")
        }
        description={
          txType === "REFUND"
            ? bi(
                "Enter a positive amount — it will automatically deduct from the member's balance and mess fund.",
                "ধনাত্মক পরিমাণ লিখুন — এটি স্বয়ংক্রিয়ভাবে সদস্যের ব্যালেন্স ও মেস ফান্ড থেকে কমে যাবে।"
              )
            : bi(
                "Record money added by a member to the mess fund.",
                "সদস্য মেস ফান্ডে যে টাকা জমা দিয়েছেন তা লিপিবদ্ধ করুন।"
              )
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="dep-type" className="block text-sm font-semibold">
              {bi("Transaction Type", "লেনদেনের ধরন")} <span aria-hidden="true">*</span>
            </label>
            <select
              id="dep-type"
              value={txType}
              onChange={(e) => setTxType(e.target.value as "DEPOSIT" | "REFUND")}
              className="w-full"
            >
              <option value="DEPOSIT">{bi("Deposit — টাকা জমা (+)", "টাকা জমা (+)")}</option>
              <option value="REFUND">{bi("Refund / Withdraw — টাকা ফেরত (−)", "টাকা ফেরত / উত্তোলন (−)")}</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="dep-member" className="block text-sm font-semibold">
              {bi("Member", "সদস্য")} <span aria-hidden="true">*</span>
            </label>
            <select
              id="dep-member"
              required
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="w-full"
            >
              <option value="" disabled>
                {bi("Select member", "সদস্য নির্বাচন করুন")}
              </option>
              {data?.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName} {m.status === "INACTIVE" ? bi("(Inactive)", "(নিষ্ক্রিয়)") : ""}
                </option>
              ))}
            </select>
            {selectedMemberInfo && (
              <div
                className="mt-2 px-3 py-2 rounded-lg text-xs flex flex-wrap items-center justify-between gap-2 border"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-secondary)",
                }}
              >
                <span>
                  {bi("Net Deposited:", "নিট জমা:")}{" "}
                  <strong className="tabular-nums" style={{ color: "var(--text-primary)" }}>
                    {formatTaka(selectedMemberInfo.totalDeposited)}
                  </strong>
                </span>
                <span>
                  {bi("Available Balance:", "বর্তমান ব্যালেন্স:")}{" "}
                  <strong
                    className="tabular-nums"
                    style={{
                      color:
                        selectedMemberInfo.availableBalance < 0
                          ? "var(--danger)"
                          : "var(--accent-text)",
                    }}
                  >
                    {formatTaka(selectedMemberInfo.availableBalance)}
                  </strong>
                </span>
                {txType === "REFUND" && validPositiveAmount > 0 && !editing && (
                  <span className="w-full pt-1 border-t tabular-nums" style={{ borderColor: "var(--border-default)" }}>
                    {bi("After", "ফেরত দেওয়ার পর")}{" "}
                    <strong>{formatTaka(validPositiveAmount)}</strong>{" "}
                    {bi("refund → New Balance:", "→ নতুন ব্যালেন্স:")}{" "}
                    <strong
                      style={{
                        color:
                          selectedMemberInfo.availableBalance - validPositiveAmount < 0
                            ? "var(--danger)"
                            : "var(--accent-text)",
                      }}
                    >
                      {formatTaka(selectedMemberInfo.availableBalance - validPositiveAmount)}
                    </strong>
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="dep-amount" className="block text-sm font-semibold">
                {txType === "REFUND"
                  ? bi("Refund Amount (৳)", "ফেরতের পরিমাণ (৳)")
                  : bi("Deposit Amount (৳)", "জমার পরিমাণ (৳)")}{" "}
                <span aria-hidden="true">*</span>
              </label>
              <input
                id="dep-amount"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={
                  txType === "REFUND"
                    ? bi("e.g., 200", "যেমন: 200")
                    : bi("e.g., 2000", "যেমন: 2000")
                }
                className="w-full tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="dep-date" className="block text-sm font-semibold">
                {bi("Date", "তারিখ")} <span aria-hidden="true">*</span>
              </label>
              <input
                id="dep-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="dep-method" className="block text-sm font-semibold">
                {bi("Payment Method", "পেমেন্ট মাধ্যম")}
              </label>
              <select
                id="dep-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full"
              >
                {Object.keys(PAYMENT_METHOD_LABELS).map((k) => (
                  <option key={k} value={k}>
                    {getPaymentMethodLabel(k, lang)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="dep-ref" className="block text-sm font-semibold">
                {bi("Transaction Ref (optional)", "ট্রানজেকশন রেফ (ঐচ্ছিক)")}
              </label>
              <input
                id="dep-ref"
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder={bi("bKash/Nagad TrxID", "বিকাশ/নগদ TrxID")}
                className="w-full"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="dep-desc" className="block text-sm font-semibold">
              {bi("Note / Reason (optional)", "নোট / কারণ (ঐচ্ছিক)")}
            </label>
            <input
              id="dep-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                txType === "REFUND"
                  ? bi("e.g., Returned ৳200 from deposit", "যেমন: জমা থেকে ৳২০০ ফেরত")
                  : bi("e.g., December mess advance", "যেমন: ডিসেম্বর মাসের জমা")
              }
              className="w-full"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="btn btn-secondary"
            >
              {bi("Cancel", "বাতিল")}
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`btn ${txType === "REFUND" ? "btn-danger" : "btn-primary"}`}
            >
              {saving
                ? bi("Saving...", "সংরক্ষণ হচ্ছে...")
                : editing
                  ? bi("Save Changes", "পরিবর্তন সংরক্ষণ")
                  : txType === "REFUND"
                    ? bi("Record Refund (−)", "টাকা ফেরত সংরক্ষণ (−)")
                    : bi("Record Deposit (+)", "টাকা জমা সংরক্ষণ (+)")}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title={
          deletingItem?.type === "REFUND"
            ? bi("Delete Refund Record?", "টাকা ফেরতের রেকর্ড মুছবেন?")
            : bi("Delete Deposit Record?", "টাকা জমার রেকর্ড মুছবেন?")
        }
        message={
          deletingItem
            ? bi(
                `Delete ${deletingItem.memberName}'s ${deletingItem.type === "REFUND" ? "refund" : "deposit"} of ${formatTaka(deletingItem.amount)} from ${formatDateDisplay(deletingItem.date)}? All balances will update automatically.`,
                `${formatDateDisplay(deletingItem.date)} তারিখে ${deletingItem.memberName}-এর ${formatTaka(deletingItem.amount)} ${deletingItem.type === "REFUND" ? "ফেরত" : "জমা"} রেকর্ডটি মুছে ফেলবেন? সব ব্যালেন্স স্বয়ংক্রিয়ভাবে আপডেট হবে।`
              )
            : ""
        }
      />
    </div>
  );
}
