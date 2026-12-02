"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Banknote,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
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

interface FinePaymentRow {
  id: string;
  amount: number;
  date: string;
  paymentMethod: string;
  note: string | null;
}

interface FineItem {
  id: string;
  memberId: string;
  memberName: string;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  reason: string;
  date: string;
  status: "UNPAID" | "PARTIAL" | "PAID";
  payments: FinePaymentRow[];
}

interface FinesResponse {
  summary: {
    totalAssigned: number;
    totalCollected: number;
    totalOutstanding: number;
    count: number;
    unpaidCount: number;
  };
  fines: FineItem[];
  members: Array<{ id: string; fullName: string; status: string }>;
  periods: PeriodOption[];
}

export default function FinesPage() {
  const { lang, bi } = useLang();
  const [data, setData] = useState<FinesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const [scopeFilter, setScopeFilter] = useState<ScopeFilterValue>({
    mode: "all",
    periodId: "",
    month: getCurrentMonthISO(),
  });
  const [memberFilter, setMemberFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Assign / Edit Fine Modal
  const [fineModalOpen, setFineModalOpen] = useState(false);
  const [editingFine, setEditingFine] = useState<FineItem | null>(null);
  const [memberId, setMemberId] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(getTodayISO());
  const [savingFine, setSavingFine] = useState(false);

  // Record Payment Modal (supports partial or full)
  const [payingFine, setPayingFine] = useState<FineItem | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(getTodayISO());
  const [payMethod, setPayMethod] = useState("CASH");
  const [payNote, setPayNote] = useState("");
  const [savingPay, setSavingPay] = useState(false);

  // Delete Fine confirmation
  const [deletingFine, setDeletingFine] = useState<FineItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadFines = useCallback(async () => {
    setLoading(true);
    try {
      const params = buildScopeQueryParams(scopeFilter);
      if (memberFilter) params.set("memberId", memberFilter);
      if (statusFilter) params.set("status", statusFilter);
      const res = await fetch(`/api/fines?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "Failed to load fines." });
        return;
      }
      setData(json);
    } catch {
      setFeedback({ type: "error", text: "Network error while loading fines." });
    } finally {
      setLoading(false);
    }
  }, [scopeFilter, memberFilter, statusFilter]);

  useEffect(() => {
    loadFines();
  }, [loadFines]);

  const openAssignFine = () => {
    setEditingFine(null);
    const firstActive = data?.members.find((m) => m.status === "ACTIVE") ?? data?.members[0];
    setMemberId(firstActive?.id ?? "");
    setAmount("");
    setReason("");
    setDate(getTodayISO());
    setFineModalOpen(true);
  };

  const openEditFine = (f: FineItem) => {
    setEditingFine(f);
    setMemberId(f.memberId);
    setAmount(String(f.amount));
    setReason(f.reason);
    setDate(f.date);
    setFineModalOpen(true);
  };

  const openPayModal = (f: FineItem) => {
    setPayingFine(f);
    setPayAmount(String(f.remainingAmount));
    setPayDate(getTodayISO());
    setPayMethod("CASH");
    setPayNote("");
  };

  const handleSaveFine = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFine(true);
    setFeedback(null);
    try {
      const url = editingFine ? `/api/fines/${editingFine.id}` : "/api/fines";
      const method = editingFine ? "PATCH" : "POST";
      const body = editingFine
        ? { amount: Number(amount), reason, date }
        : { memberId, amount: Number(amount), reason, date };
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "Failed to save fine." });
        return;
      }
      setFineModalOpen(false);
      setFeedback({
        type: "success",
        text: editingFine
          ? bi("Fine updated.", "জরিমানা আপডেট হয়েছে।")
          : bi("Fine assigned successfully.", "জরিমানা সফলভাবে যোগ হয়েছে।"),
      });
      await loadFines();
    } finally {
      setSavingFine(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingFine) return;
    setSavingPay(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/fines/${payingFine.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(payAmount),
          date: payDate,
          paymentMethod: payMethod,
          note: payNote,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error || bi("Failed to record payment.", "জরিমানা পরিশোধ সংরক্ষণ করা যায়নি।"),
        });
        return;
      }
      setPayingFine(null);
      setFeedback({
        type: "success",
        text: bi(
          `Recorded fine payment of ${formatTaka(Number(payAmount))} for ${payingFine.memberName}.`,
          `${payingFine.memberName}-এর ${formatTaka(Number(payAmount))} জরিমানা পরিশোধ লিপিবদ্ধ হয়েছে।`
        ),
      });
      await loadFines();
    } finally {
      setSavingPay(false);
    }
  };

  const handleDeletePayment = async (fineId: string, paymentId: string) => {
    const res = await fetch(`/api/fines/${fineId}/payments/${paymentId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const json = await res.json();
      setFeedback({
        type: "error",
        text: json.error || bi("Failed to delete payment.", "পরিশোধ মুছে ফেলা যায়নি।"),
      });
      return;
    }
    setFeedback({
      type: "success",
      text: bi("Fine payment removed and status updated.", "জরিমানা পরিশোধ বাতিল ও অবস্থা আপডেট হয়েছে।"),
    });
    await loadFines();
  };

  const handleDeleteFine = async () => {
    if (!deletingFine) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/fines/${deletingFine.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = await res.json();
        setFeedback({
          type: "error",
          text: json.error || bi("Failed to delete fine.", "জরিমানা মুছে ফেলা যায়নি।"),
        });
        return;
      }
      setDeletingFine(null);
      setFeedback({
        type: "success",
        text: bi("Fine deleted.", "জরিমানা মুছে ফেলা হয়েছে।"),
      });
      await loadFines();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {bi("Fine Management (জরিমানা)", "জরিমানা ব্যবস্থাপনা")}
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            {bi(
              "Assign fines, track paid/partial/unpaid status, and collect partial or full fine payments.",
              "সদস্যদের জরিমানা ধার্য করুন, পরিশোধ/আংশিক/বাকি অবস্থা দেখুন এবং জরিমানা আদায় করুন।"
            )}
          </p>
        </div>

        <button type="button" onClick={openAssignFine} className="btn btn-primary">
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>{bi("Assign Fine", "জরিমানা যোগ করুন")}</span>
        </button>
      </div>

      <ToastBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase" style={{ color: "var(--text-secondary)" }}>
            {bi("Total Fines Assigned", "মোট ধার্য জরিমানা")}
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums">
            {formatTaka(data?.summary.totalAssigned ?? 0)}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase" style={{ color: "var(--text-secondary)" }}>
            {bi("Total Fines Collected", "মোট আদায় জরিমানা")}
          </div>
          <div
            className="text-2xl font-extrabold mt-1 tabular-nums"
            style={{ color: "var(--accent-text)" }}
          >
            {formatTaka(data?.summary.totalCollected ?? 0)}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase" style={{ color: "var(--text-secondary)" }}>
            {bi("Outstanding Unpaid Fines", "অপরিশোধিত বাকি জরিমানা")}
          </div>
          <div
            className="text-2xl font-extrabold mt-1 tabular-nums"
            style={{
              color:
                (data?.summary.totalOutstanding ?? 0) > 0
                  ? "var(--danger)"
                  : "var(--text-primary)",
            }}
          >
            {formatTaka(data?.summary.totalOutstanding ?? 0)}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {data && (
          <ScopeSelector
            value={scopeFilter}
            onChange={setScopeFilter}
            periods={data.periods}
          />
        )}
        <select
          aria-label={bi("Filter fines by member", "সদস্য অনুযায়ী জরিমানা ফিল্টার")}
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
          aria-label={bi("Filter fines by status", "অবস্থা অনুযায়ী জরিমানা ফিল্টার")}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="!min-h-[42px] text-sm"
        >
          <option value="">{bi("All Statuses", "সব অবস্থা")}</option>
          <option value="UNPAID">{bi("Unpaid", "বাকি")}</option>
          <option value="PARTIAL">{bi("Partially Paid", "আংশিক পরিশোধ")}</option>
          <option value="PAID">{bi("Paid", "পরিশোধিত")}</option>
        </select>
      </div>

      {/* Fines Table */}
      <div className="table-wrapper" role="region" aria-label={bi("Fines register", "জরিমানা তালিকা")} tabIndex={0}>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">{bi("Date", "তারিখ")}</th>
              <th scope="col">{bi("Member", "সদস্য")}</th>
              <th scope="col">{bi("Reason", "কারণ")}</th>
              <th scope="col">{bi("Status", "অবস্থা")}</th>
              <th scope="col" className="text-right">{bi("Fine", "জরিমানা")}</th>
              <th scope="col" className="text-right">{bi("Paid", "পরিশোধ")}</th>
              <th scope="col" className="text-right">{bi("Remaining", "বাকি")}</th>
              <th scope="col" className="text-right">{bi("Actions", "অ্যাকশন")}</th>
            </tr>
          </thead>
          <tbody>
            {!data || data.fines.length === 0 ? (
              <tr>
                <td colSpan={8} className="text-center py-8" style={{ color: "var(--text-secondary)" }}>
                  {loading
                    ? bi("Loading fines...", "জরিমানা তালিকা লোড হচ্ছে...")
                    : bi("No fines recorded for this filter.", "এই ফিল্টারে কোনো জরিমানা পাওয়া যায়নি।")}
                </td>
              </tr>
            ) : (
              data.fines.map((f) => {
                const isExpanded = expandedId === f.id;
                return (
                  <FragmentRow
                    key={f.id}
                    fine={f}
                    lang={lang}
                    bi={bi}
                    isExpanded={isExpanded}
                    onToggleExpand={() =>
                      setExpandedId((prev) => (prev === f.id ? null : f.id))
                    }
                    onPay={() => openPayModal(f)}
                    onEdit={() => openEditFine(f)}
                    onDelete={() => setDeletingFine(f)}
                    onDeletePayment={(pid) => handleDeletePayment(f.id, pid)}
                  />
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Assign / Edit Fine Modal */}
      <ModalDialog
        open={fineModalOpen}
        onClose={() => setFineModalOpen(false)}
        title={
          editingFine
            ? bi("Edit Fine", "জরিমানা সম্পাদনা")
            : bi("Assign Fine (জরিমানা)", "নতুন জরিমানা যোগ করুন")
        }
      >
        <form onSubmit={handleSaveFine} className="space-y-4">
          {!editingFine && (
            <div className="space-y-1.5">
              <label htmlFor="fine-member" className="block text-sm font-semibold">
                {bi("Member", "সদস্য")} <span aria-hidden="true">*</span>
              </label>
              <select
                id="fine-member"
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
                    {m.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="fine-amount" className="block text-sm font-semibold">
                {bi("Fine Amount (৳)", "জরিমানার পরিমাণ (৳)")} <span aria-hidden="true">*</span>
              </label>
              <input
                id="fine-amount"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={bi("e.g., 100", "যেমন: 100")}
                className="w-full tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="fine-date" className="block text-sm font-semibold">
                {bi("Fine Date", "জরিমানার তারিখ")} <span aria-hidden="true">*</span>
              </label>
              <input
                id="fine-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="fine-reason" className="block text-sm font-semibold">
              {bi("Reason", "কারণ")} <span aria-hidden="true">*</span>
            </label>
            <input
              id="fine-reason"
              type="text"
              required
              minLength={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={bi(
                "e.g., Late payment, Mess rule violation",
                "যেমন: দেরিতে জমা, মেসের নিয়ম ভঙ্গ"
              )}
              className="w-full"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setFineModalOpen(false)}
              className="btn btn-secondary"
            >
              {bi("Cancel", "বাতিল")}
            </button>
            <button type="submit" disabled={savingFine} className="btn btn-primary">
              {savingFine
                ? bi("Saving...", "সংরক্ষণ হচ্ছে...")
                : editingFine
                  ? bi("Save Changes", "পরিবর্তন সংরক্ষণ")
                  : bi("Assign Fine", "জরিমানা যোগ করুন")}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Record Fine Payment Modal */}
      <ModalDialog
        open={Boolean(payingFine)}
        onClose={() => setPayingFine(null)}
        title={bi("Collect Fine Payment", "জরিমানা আদায় করুন")}
        description={
          payingFine
            ? `${payingFine.memberName} · ${payingFine.reason} · ${bi("Remaining due:", "বাকি:")} ${formatTaka(payingFine.remainingAmount)}`
            : undefined
        }
      >
        {payingFine && (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="pay-amount" className="block text-sm font-semibold">
                  {bi("Payment Amount (৳)", "পরিশোধের পরিমাণ (৳)")} <span aria-hidden="true">*</span>
                </label>
                <input
                  id="pay-amount"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  max={payingFine.remainingAmount}
                  step="0.01"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full tabular-nums"
                />
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  {bi(
                    `Enter partial or full amount up to ${formatTaka(payingFine.remainingAmount)}.`,
                    `সর্বোচ্চ ${formatTaka(payingFine.remainingAmount)} পর্যন্ত আংশিক বা সম্পূর্ণ পরিমাণ লিখুন।`
                  )}
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="pay-date" className="block text-sm font-semibold">
                  {bi("Payment Date", "পরিশোধের তারিখ")} <span aria-hidden="true">*</span>
                </label>
                <input
                  id="pay-date"
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="pay-method" className="block text-sm font-semibold">
                  {bi("Method", "মাধ্যম")}
                </label>
                <select
                  id="pay-method"
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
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
                <label htmlFor="pay-note" className="block text-sm font-semibold">
                  {bi("Note (optional)", "নোট (ঐচ্ছিক)")}
                </label>
                <input
                  id="pay-note"
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder={bi("e.g., Partial payment", "যেমন: আংশিক পরিশোধ")}
                  className="w-full"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPayingFine(null)}
                className="btn btn-secondary"
              >
                {bi("Cancel", "বাতিল")}
              </button>
              <button type="submit" disabled={savingPay} className="btn btn-primary">
                {savingPay
                  ? bi("Recording...", "সংরক্ষণ হচ্ছে...")
                  : bi("Record Payment", "পরিশোধ সংরক্ষণ করুন")}
              </button>
            </div>
          </form>
        )}
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deletingFine)}
        onClose={() => setDeletingFine(null)}
        onConfirm={handleDeleteFine}
        loading={deleting}
        title={bi("Delete Fine Record?", "জরিমানা মুছে ফেলবেন?")}
        message={
          deletingFine
            ? bi(
                `Delete ${deletingFine.memberName}'s fine of ${formatTaka(deletingFine.amount)} ("${deletingFine.reason}") along with any linked fine payments?`,
                `${deletingFine.memberName}-এর ${formatTaka(deletingFine.amount)} জরিমানা ("${deletingFine.reason}") এবং সংশ্লিষ্ট সব পরিশোধ মুছে ফেলতে চান?`
              )
            : ""
        }
      />
    </div>
  );
}

function FragmentRow({
  fine,
  lang,
  bi,
  isExpanded,
  onToggleExpand,
  onPay,
  onEdit,
  onDelete,
  onDeletePayment,
}: {
  fine: FineItem;
  lang: "en" | "bn";
  bi: (en: string, bn: string) => string;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onPay: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onDeletePayment: (paymentId: string) => void;
}) {
  return (
    <>
      <tr>
        <td className="whitespace-nowrap">{formatDateDisplay(fine.date)}</td>
        <th scope="row" className="font-semibold">{fine.memberName}</th>
        <td>{fine.reason}</td>
        <td>
          <StatusBadge
            variant={
              fine.status === "PAID"
                ? "paid"
                : fine.status === "PARTIAL"
                  ? "partial"
                  : "unpaid"
            }
            label={
              fine.status === "PAID"
                ? bi("Paid", "পরিশোধিত")
                : fine.status === "PARTIAL"
                  ? bi("Partial", "আংশিক")
                  : bi("Unpaid", "বাকি")
            }
          />
        </td>
        <td className="text-right tabular-nums">{formatTaka(fine.amount)}</td>
        <td className="text-right tabular-nums" style={{ color: "var(--accent-text)" }}>
          {formatTaka(fine.paidAmount)}
        </td>
        <td
          className="text-right font-bold tabular-nums"
          style={{ color: fine.remainingAmount > 0 ? "var(--danger)" : "var(--text-secondary)" }}
        >
          {formatTaka(fine.remainingAmount)}
        </td>
        <td className="text-right">
          <div className="inline-flex items-center gap-1">
            {fine.remainingAmount > 0 && (
              <button
                type="button"
                onClick={onPay}
                className="btn btn-primary btn-sm"
              >
                <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{bi("Pay", "পরিশোধ")}</span>
              </button>
            )}
            {fine.payments.length > 0 && (
              <button
                type="button"
                onClick={onToggleExpand}
                aria-expanded={isExpanded}
                className="btn btn-secondary btn-sm !px-2"
                aria-label={bi(`Toggle payment history for ${fine.memberName}`, `${fine.memberName}-এর পরিশোধের ইতিহাস দেখুন`)}
              >
                {isExpanded ? (
                  <ChevronUp className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onEdit}
              className="btn btn-ghost btn-sm !px-2"
              aria-label={bi(`Edit fine for ${fine.memberName}`, `${fine.memberName}-এর জরিমানা সম্পাদনা`)}
            >
              <Pencil className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="btn btn-ghost btn-sm !px-2"
              style={{ color: "var(--danger)" }}
              aria-label={bi(`Delete fine for ${fine.memberName}`, `${fine.memberName}-এর জরিমানা মুছুন`)}
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </td>
      </tr>
      {isExpanded && fine.payments.length > 0 && (
        <tr>
          <td colSpan={8} style={{ backgroundColor: "var(--bg-subtle)" }}>
            <div className="px-2 py-2 space-y-2">
              <div className="text-xs font-bold uppercase" style={{ color: "var(--text-secondary)" }}>
                {bi("Payment History", "পরিশোধের ইতিহাস")} ({fine.payments.length})
              </div>
              <ul className="space-y-1.5 list-none p-0 m-0">
                {fine.payments.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border text-sm"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    <div>
                      <strong>{formatTaka(p.amount)}</strong> ·{" "}
                      <span>{formatDateDisplay(p.date)}</span> ·{" "}
                      <span style={{ color: "var(--text-secondary)" }}>
                        {getPaymentMethodLabel(p.paymentMethod, lang)}
                      </span>
                      {p.note && (
                        <span style={{ color: "var(--text-secondary)" }}> — {p.note}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeletePayment(p.id)}
                      className="btn btn-ghost btn-sm"
                      style={{ color: "var(--danger)" }}
                    >
                      {bi("Undo Payment", "পরিশোধ বাতিল")}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
