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
  const { bi } = useLang();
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
          ? "Record updated and balances recalculated."
          : txType === "REFUND"
            ? `Refund of ${formatTaka(Number(amount))} recorded (deducted from member balance & mess fund).`
            : `Deposit of ${formatTaka(Number(amount))} recorded successfully.`,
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
        setFeedback({ type: "error", text: json.error || "Failed to delete record." });
        return;
      }
      setDeletingItem(null);
      setFeedback({ type: "success", text: "Record deleted and balances recalculated." });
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
            Total Deposited (টাকা জমা)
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
            Total Refunded (টাকা ফেরত)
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
              Net Deposits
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
          aria-label="Filter by deposit or refund type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as "" | "DEPOSIT" | "REFUND")}
          className="!min-h-[42px] text-sm"
        >
          <option value="">Deposits & Refunds</option>
          <option value="DEPOSIT">Deposits Only (জমা)</option>
          <option value="REFUND">Refunds Only (ফেরত)</option>
        </select>
        <select
          aria-label="Filter deposits by member"
          value={memberFilter}
          onChange={(e) => setMemberFilter(e.target.value)}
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
          aria-label="Filter deposits by payment method"
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="!min-h-[42px] text-sm"
        >
          <option value="">All Methods</option>
          {Object.entries(PAYMENT_METHOD_LABELS).map(([k, lbl]) => (
            <option key={k} value={k}>
              {lbl}
            </option>
          ))}
        </select>
      </div>

      {/* Member-wise Net Deposit Summary */}
      {data && data.memberTotals.length > 0 && (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" aria-label="Member-wise deposit totals">
          {data.memberTotals.map((mt) => (
            <div key={mt.memberId} className="card p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-bold text-sm truncate">{mt.memberName}</div>
                <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  {mt.refunded > 0
                    ? `Deposited ${formatTaka(mt.gross)} · Refunded ${formatTaka(mt.refunded)}`
                    : `${mt.count} record${mt.count === 1 ? "" : "s"}`}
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
      <div className="table-wrapper" role="region" aria-label="Deposit and refund history" tabIndex={0}>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Type</th>
              <th scope="col">Member</th>
              <th scope="col">Method</th>
              <th scope="col">Reference / Note</th>
              <th scope="col" className="text-right">Amount</th>
              <th scope="col" className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {!data || data.deposits.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-8" style={{ color: "var(--text-secondary)" }}>
                  {loading ? "Loading records..." : "No deposits or refunds recorded for this filter."}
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
                        label={isRefund ? "Refund (ফেরত)" : "Deposit (জমা)"}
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
                        {PAYMENT_METHOD_LABELS[d.paymentMethod] ?? d.paymentMethod}
                      </span>
                    </td>
                    <td style={{ color: "var(--text-secondary)" }}>
                      {[d.description, d.reference ? `Ref: ${d.reference}` : ""]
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
                            aria-label={`Record refund for ${d.memberName}`}
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Refund</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(d)}
                          className="btn btn-secondary btn-sm"
                          aria-label={`Edit ${isRefund ? "refund" : "deposit"} for ${d.memberName}`}
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingItem(d)}
                          className="btn btn-ghost btn-sm"
                          style={{ color: "var(--danger)" }}
                          aria-label={`Delete ${isRefund ? "refund" : "deposit"} for ${d.memberName}`}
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
            ? "Edit Deposit / Refund"
            : txType === "REFUND"
              ? "Record Deposit Refund (টাকা ফেরত)"
              : "Add Member Deposit (টাকা জমা)"
        }
        description={
          txType === "REFUND"
            ? "Enter a positive amount — it will automatically deduct from the member's balance and mess fund."
            : "Record money added by a member to the mess fund."
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="dep-type" className="block text-sm font-semibold">
              Transaction Type <span aria-hidden="true">*</span>
            </label>
            <select
              id="dep-type"
              value={txType}
              onChange={(e) => setTxType(e.target.value as "DEPOSIT" | "REFUND")}
              className="w-full"
            >
              <option value="DEPOSIT">Deposit — টাকা জমা (+)</option>
              <option value="REFUND">Refund / Withdraw — টাকা ফেরত (−)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="dep-member" className="block text-sm font-semibold">
              Member <span aria-hidden="true">*</span>
            </label>
            <select
              id="dep-member"
              required
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="w-full"
            >
              <option value="" disabled>
                Select member
              </option>
              {data?.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName} {m.status === "INACTIVE" ? "(Inactive)" : ""}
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
                  Net Deposited:{" "}
                  <strong className="tabular-nums" style={{ color: "var(--text-primary)" }}>
                    {formatTaka(selectedMemberInfo.totalDeposited)}
                  </strong>
                </span>
                <span>
                  Available Balance:{" "}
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
                    After <strong>{formatTaka(validPositiveAmount)}</strong> refund → New Balance:{" "}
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
                {txType === "REFUND" ? "Refund Amount (৳)" : "Deposit Amount (৳)"}{" "}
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
                placeholder={txType === "REFUND" ? "e.g., 200" : "e.g., 2000"}
                className="w-full tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="dep-date" className="block text-sm font-semibold">
                Date <span aria-hidden="true">*</span>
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
                Payment Method
              </label>
              <select
                id="dep-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full"
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="dep-ref" className="block text-sm font-semibold">
                Transaction Ref (optional)
              </label>
              <input
                id="dep-ref"
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="bKash/Nagad TrxID"
                className="w-full"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="dep-desc" className="block text-sm font-semibold">
              Note / Reason (optional)
            </label>
            <input
              id="dep-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                txType === "REFUND"
                  ? "e.g., Returned ৳200 from deposit"
                  : "e.g., December mess advance"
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
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`btn ${txType === "REFUND" ? "btn-danger" : "btn-primary"}`}
            >
              {saving
                ? "Saving..."
                : editing
                  ? "Save Changes"
                  : txType === "REFUND"
                    ? "Record Refund (−)"
                    : "Record Deposit (+)"}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title={deletingItem?.type === "REFUND" ? "Delete Refund Record?" : "Delete Deposit Record?"}
        message={
          deletingItem
            ? `Delete ${deletingItem.memberName}'s ${deletingItem.type === "REFUND" ? "refund" : "deposit"} of ${formatTaka(deletingItem.amount)} from ${formatDateDisplay(deletingItem.date)}? All balances will update automatically.`
            : ""
        }
      />
    </div>
  );
}
