"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useLang } from "@/components/LanguageProvider";
import { ModalDialog } from "@/components/ModalDialog";
import { FeedbackMessage, ToastBanner } from "@/components/ToastBanner";
import {
  formatDateDisplay,
  formatTaka,
  getTodayISO,
  shiftDateISO,
  toPaisa,
  fromPaisa,
} from "@/lib/money";

interface MemberBasic {
  id: string;
  fullName: string;
  status: string;
}

interface DailyExpenseEntry {
  id: string;
  memberId: string;
  memberName: string;
  amount: number;
  date: string;
  note: string | null;
  createdAt: string;
}

interface MonthlyHistoryRow {
  date: string;
  total: number;
  entryCount: number;
  members: Array<{ memberId: string; memberName: string; amount: number }>;
}

interface DailyExpensesResponse {
  date: string;
  month: string;
  monthLabel: string;
  dayTotal: number;
  monthTotal: number;
  activeMembers: MemberBasic[];
  allMembers: MemberBasic[];
  memberDateTotals: Record<string, { total: number; count: number }>;
  entries: DailyExpenseEntry[];
  monthlyHistory: MonthlyHistoryRow[];
}

export default function DailyExpensesPage() {
  const { bi } = useLang();
  const [selectedDate, setSelectedDate] = useState<string>(getTodayISO());
  const [selectedMonth, setSelectedMonth] = useState<string>(getTodayISO().slice(0, 7));
  const [data, setData] = useState<DailyExpensesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  // Batch quick-entry state: { [memberId]: { amount: string, note: string } }
  const [batchValues, setBatchValues] = useState<
    Record<string, { amount: string; note: string }>
  >({});
  const [savingBatch, setSavingBatch] = useState(false);

  // Duplicate warning modal when saving batch over existing date entries
  const [dupConflict, setDupConflict] = useState<{
    duplicateMembers: string[];
    entries: Array<{ memberId: string; amount: number; note: string }>;
  } | null>(null);

  // Edit single entry modal
  const [editingEntry, setEditingEntry] = useState<DailyExpenseEntry | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editNote, setEditNote] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation modal
  const [deletingEntry, setDeletingEntry] = useState<DailyExpenseEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async (date: string, month: string) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/daily-expenses?date=${encodeURIComponent(date)}&month=${encodeURIComponent(month)}`
      );
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "Failed to load expenses." });
        return;
      }
      setData(json);
    } catch {
      setFeedback({ type: "error", text: "Network error while loading daily expenses." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(selectedDate, selectedMonth);
  }, [selectedDate, selectedMonth, loadData]);

  const handleDateChange = (nextDate: string) => {
    setSelectedDate(nextDate);
    if (nextDate.slice(0, 7) !== selectedMonth) {
      setSelectedMonth(nextDate.slice(0, 7));
    }
    setBatchValues({});
  };

  // Live auto-calculated batch total
  const batchTotal = useMemo(() => {
    let paisa = 0;
    for (const v of Object.values(batchValues)) {
      const num = Number(v.amount);
      if (Number.isFinite(num) && num > 0) {
        paisa += toPaisa(num);
      }
    }
    return fromPaisa(paisa);
  }, [batchValues]);

  const submitBatch = async (
    entries: Array<{ memberId: string; amount: number; note: string }>,
    mode: "append" | "replace_date",
    allowDuplicate: boolean
  ) => {
    setSavingBatch(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/daily-expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          mode,
          allowDuplicate,
          entries,
        }),
      });
      const json = await res.json();

      if (res.status === 409 && json.code === "DUPLICATE_DATE_ENTRIES") {
        setDupConflict({
          duplicateMembers: json.duplicateMembers || [],
          entries,
        });
        return;
      }

      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "Failed to save expenses." });
        return;
      }

      setDupConflict(null);
      setBatchValues({});
      setFeedback({
        type: "success",
        text: bi(
          `Saved ${json.count} daily expense record${json.count === 1 ? "" : "s"} for ${formatDateDisplay(selectedDate)}.`,
          `${formatDateDisplay(selectedDate)} তারিখের ${json.count}টি দৈনিক খরচ সংরক্ষণ হয়েছে।`
        ),
      });
      await loadData(selectedDate, selectedMonth);
    } catch {
      setFeedback({
        type: "error",
        text: bi(
          "Network error while saving daily expenses.",
          "দৈনিক খরচ সংরক্ষণে নেটওয়ার্ক সমস্যা হয়েছে।"
        ),
      });
    } finally {
      setSavingBatch(false);
    }
  };

  const handleBatchFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;

    const entries: Array<{ memberId: string; amount: number; note: string }> = [];
    for (const m of data.activeMembers) {
      const raw = batchValues[m.id]?.amount?.trim() ?? "";
      if (!raw) continue;
      const num = Number(raw);
      if (!Number.isFinite(num) || num <= 0) {
        setFeedback({
          type: "error",
          text: bi(
            `Enter a valid amount greater than ৳0 for ${m.fullName}.`,
            `${m.fullName}-এর জন্য ৳০ এর বেশি সঠিক পরিমাণ লিখুন।`
          ),
        });
        return;
      }
      entries.push({
        memberId: m.id,
        amount: Math.round(num * 100) / 100,
        note: batchValues[m.id]?.note?.trim() ?? "",
      });
    }

    if (entries.length === 0) {
      setFeedback({
        type: "error",
        text: bi(
          "Enter an amount for at least one member before saving.",
          "সংরক্ষণ করার আগে কমপক্ষে একজন সদস্যের খরচ লিখুন।"
        ),
      });
      return;
    }

    await submitBatch(entries, "append", false);
  };

  const openEditModal = (entry: DailyExpenseEntry) => {
    setEditingEntry(entry);
    setEditAmount(String(entry.amount));
    setEditDate(entry.date);
    setEditNote(entry.note ?? "");
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/daily-expenses/${editingEntry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(editAmount),
          date: editDate,
          note: editNote,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error || bi("Failed to update expense.", "খরচ আপডেট করা যায়নি।"),
        });
        return;
      }
      setEditingEntry(null);
      setFeedback({
        type: "success",
        text: bi("Expense record updated.", "খরচের রেকর্ড আপডেট হয়েছে।"),
      });
      await loadData(selectedDate, selectedMonth);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingEntry) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/daily-expenses/${deletingEntry.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = await res.json();
        setFeedback({
          type: "error",
          text: json.error || bi("Failed to delete expense.", "খরচ মুছে ফেলা যায়নি।"),
        });
        return;
      }
      setDeletingEntry(null);
      setFeedback({
        type: "success",
        text: bi("Expense record deleted.", "খরচের রেকর্ড মুছে ফেলা হয়েছে।"),
      });
      await loadData(selectedDate, selectedMonth);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {bi("Daily Expense Management", "দৈনিক খরচ ব্যবস্থাপনা")}
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            {bi(
              "Enter all active members' daily spending on one screen, navigate dates, and review monthly history.",
              "এক স্ক্রিনেই সব সদস্যের দৈনিক খরচ লিখুন, তারিখ পরিবর্তন করুন এবং মাসিক ইতিহাস দেখুন।"
            )}
          </p>
        </div>

        {/* Date Navigation Bar */}
        <div
          className="flex flex-wrap items-center gap-2 p-2 rounded-xl border"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-default)",
          }}
        >
          <button
            type="button"
            onClick={() => handleDateChange(shiftDateISO(selectedDate, -1))}
            className="btn btn-secondary btn-sm !px-2.5"
            aria-label={bi("Previous day", "আগের দিন")}
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">{bi("Prev", "আগে")}</span>
          </button>

          <label htmlFor="expense-date-picker" className="sr-only">
            {bi("Select expense date", "খরচের তারিখ নির্বাচন করুন")}
          </label>
          <input
            id="expense-date-picker"
            type="date"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) handleDateChange(e.target.value);
            }}
            className="!min-h-[38px] !py-1.5 text-sm font-semibold"
          />

          <button
            type="button"
            onClick={() => handleDateChange(shiftDateISO(selectedDate, 1))}
            className="btn btn-secondary btn-sm !px-2.5"
            aria-label={bi("Next day", "পরের দিন")}
          >
            <span className="hidden sm:inline">{bi("Next", "পরে")}</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => handleDateChange(getTodayISO())}
            className="btn btn-ghost btn-sm"
          >
            {bi("Today", "আজ")}
          </button>
        </div>
      </div>

      <ToastBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Quick One-Screen Batch Daily Expense Entry */}
      <section className="card p-5 sm:p-6 space-y-5" aria-labelledby="batch-entry-heading">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b" style={{ borderColor: "var(--border-default)" }}>
          <div>
            <h2 id="batch-entry-heading" className="text-lg font-bold flex items-center gap-2">
              <Calendar className="w-5 h-5" style={{ color: "var(--accent)" }} aria-hidden="true" />
              <span>
                {bi("Daily Expense Entry", "দৈনিক খরচ এন্ট্রি")} — {formatDateDisplay(selectedDate)}
              </span>
            </h2>
            <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
              {bi(
                "Enter amounts for all members who spent today. Leave blank to skip a member.",
                "যাঁরা আজ খরচ করেছেন তাঁদের পরিমাণ লিখুন। খরচ না থাকলে ঘর ফাঁকা রাখুন।"
              )}
            </p>
          </div>
          <div
            className="px-4 py-2.5 rounded-xl border text-right"
            style={{
              backgroundColor: "var(--accent-soft)",
              borderColor: "var(--accent)",
            }}
          >
            <div className="text-xs font-semibold uppercase" style={{ color: "var(--accent-text)" }}>
              {bi("Entry Batch Total", "এই এন্ট্রির মোট")}
            </div>
            <div
              className="text-2xl font-extrabold tabular-nums"
              style={{ color: "var(--accent-text)" }}
            >
              {formatTaka(batchTotal)}
            </div>
          </div>
        </div>

        <form onSubmit={handleBatchFormSubmit} className="space-y-4">
          {!data || data.activeMembers.length === 0 ? (
            <p className="text-sm py-4" style={{ color: "var(--text-secondary)" }}>
              {loading
                ? bi("Loading active members...", "সক্রিয় সদস্য তালিকা লোড হচ্ছে...")
                : bi(
                    "No active members found. Add active members first to enter daily expenses.",
                    "কোনো সক্রিয় সদস্য পাওয়া যায়নি। আগে সক্রিয় সদস্য যোগ করুন।"
                  )}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.activeMembers.map((member) => {
                const existing = data.memberDateTotals[member.id];
                const curVal = batchValues[member.id] ?? { amount: "", note: "" };
                const amountId = `batch-amt-${member.id}`;
                const noteId = `batch-note-${member.id}`;
                return (
                  <div
                    key={member.id}
                    className="p-3.5 rounded-xl border space-y-2.5"
                    style={{
                      backgroundColor: "var(--bg-subtle)",
                      borderColor: existing ? "var(--warning-border)" : "var(--border-default)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={amountId} className="font-bold text-sm">
                        {member.fullName}
                      </label>
                      {existing && (
                        <span
                          className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor: "var(--warning-bg)",
                            color: "var(--warning)",
                          }}
                        >
                          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                          {bi("Already", "ইতিমধ্যে")} {formatTaka(existing.total)} ({existing.count})
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="relative">
                        <span
                          className="absolute left-3 top-1/2 -translate-y-1/2 font-bold pointer-events-none"
                          style={{ color: "var(--text-secondary)" }}
                          aria-hidden="true"
                        >
                          ৳
                        </span>
                        <input
                          id={amountId}
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.01"
                          placeholder="0"
                          value={curVal.amount}
                          onChange={(e) =>
                            setBatchValues((prev) => ({
                              ...prev,
                              [member.id]: {
                                amount: e.target.value,
                                note: prev[member.id]?.note ?? "",
                              },
                            }))
                          }
                          className="w-full !pl-8 font-semibold tabular-nums"
                        />
                      </div>
                      <div>
                        <label htmlFor={noteId} className="sr-only">
                          {bi(`Optional note for ${member.fullName}`, `${member.fullName}-এর জন্য নোট (ঐচ্ছিক)`)}
                        </label>
                        <input
                          id={noteId}
                          type="text"
                          placeholder={bi(
                            "Optional note (e.g., Bazar, Lunch)",
                            "নোট (ঐচ্ছিক, যেমন: বাজার, দুপুর)"
                          )}
                          value={curVal.note}
                          onChange={(e) =>
                            setBatchValues((prev) => ({
                              ...prev,
                              [member.id]: {
                                amount: prev[member.id]?.amount ?? "",
                                note: e.target.value,
                              },
                            }))
                          }
                          className="w-full text-sm"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="text-sm" style={{ color: "var(--text-secondary)" }}>
              {bi(
                `Recorded on ${formatDateDisplay(selectedDate)} so far:`,
                `${formatDateDisplay(selectedDate)} তারিখে এ পর্যন্ত লিপিবদ্ধ:`
              )}{" "}
              <strong style={{ color: "var(--text-primary)" }}>
                {formatTaka(data?.dayTotal ?? 0)}
              </strong>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setBatchValues({})}
                className="btn btn-secondary"
              >
                {bi("Clear Form", "ফর্ম মুছুন")}
              </button>
              <button
                type="submit"
                disabled={savingBatch || !data?.activeMembers.length}
                className="btn btn-primary"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>
                  {savingBatch
                    ? bi("Saving...", "সংরক্ষণ হচ্ছে...")
                    : `${bi("Save Daily Expenses", "দৈনিক খরচ সংরক্ষণ করুন")} (${formatTaka(batchTotal)})`}
                </span>
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Date-wise Expense Records Table */}
      <section className="space-y-3" aria-labelledby="selected-date-records-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="selected-date-records-heading" className="text-lg font-bold">
            {bi("Recorded Expenses on", "লিপিবদ্ধ খরচ —")} {formatDateDisplay(selectedDate)}
          </h2>
          <span className="text-sm font-semibold tabular-nums">
            {bi("Daily Total:", "দিনের মোট:")}{" "}
            <span style={{ color: "var(--accent-text)" }}>
              {formatTaka(data?.dayTotal ?? 0)}
            </span>
          </span>
        </div>

        <div className="table-wrapper" role="region" aria-labelledby="selected-date-records-heading" tabIndex={0}>
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{bi("Member", "সদস্য")}</th>
                <th scope="col">{bi("Note", "নোট")}</th>
                <th scope="col" className="text-right">{bi("Amount Spent", "খরচের পরিমাণ")}</th>
                <th scope="col" className="text-right">{bi("Actions", "অ্যাকশন")}</th>
              </tr>
            </thead>
            <tbody>
              {!data || data.entries.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center py-8" style={{ color: "var(--text-secondary)" }}>
                    {loading
                      ? bi("Loading entries...", "তথ্য লোড হচ্ছে...")
                      : bi(
                          `No expenses recorded for ${formatDateDisplay(selectedDate)} yet.`,
                          `${formatDateDisplay(selectedDate)} তারিখে এখনো কোনো খরচ লিপিবদ্ধ হয়নি।`
                        )}
                  </td>
                </tr>
              ) : (
                data.entries.map((entry) => (
                  <tr key={entry.id}>
                    <th scope="row" className="font-semibold">
                      {entry.memberName}
                    </th>
                    <td style={{ color: "var(--text-secondary)" }}>
                      {entry.note || bi("Daily spending", "দৈনিক খরচ")}
                    </td>
                    <td className="text-right font-bold tabular-nums">
                      {formatTaka(entry.amount)}
                    </td>
                    <td className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(entry)}
                          className="btn btn-secondary btn-sm"
                          aria-label={bi(`Edit expense for ${entry.memberName}`, `${entry.memberName}-এর খরচ সম্পাদনা`)}
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{bi("Edit", "সম্পাদনা")}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingEntry(entry)}
                          className="btn btn-ghost btn-sm"
                          style={{ color: "var(--danger)" }}
                          aria-label={bi(`Delete expense for ${entry.memberName}`, `${entry.memberName}-এর খরচ মুছুন`)}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{bi("Delete", "মুছুন")}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {data && data.entries.length > 0 && (
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2}>
                    {bi("Total", "মোট")} ({formatDateDisplay(selectedDate)})
                  </th>
                  <td className="text-right tabular-nums">{formatTaka(data.dayTotal)}</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {/* Monthly Expense History */}
      <section className="space-y-3" aria-labelledby="monthly-history-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="monthly-history-heading" className="text-lg font-bold">
              {bi("Monthly Expense History", "মাসিক খরচের ইতিহাস")} — {data?.monthLabel ?? selectedMonth}
            </h2>
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
              {bi(
                "Click any date row to view or edit its individual records.",
                "যেকোনো তারিখে ক্লিক করে সেই দিনের বিস্তারিত খরচ দেখুন বা সম্পাদনা করুন।"
              )}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold tabular-nums">
              {bi("Month Total:", "মাসের মোট:")}{" "}
              <span style={{ color: "var(--accent-text)" }}>
                {formatTaka(data?.monthTotal ?? 0)}
              </span>
            </span>
            <label htmlFor="history-month-picker" className="sr-only">
              {bi("Select history month", "মাস নির্বাচন করুন")}
            </label>
            <input
              id="history-month-picker"
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) setSelectedMonth(e.target.value);
              }}
              className="!min-h-[38px] !py-1.5 text-sm"
            />
          </div>
        </div>

        <div className="table-wrapper" role="region" aria-labelledby="monthly-history-heading" tabIndex={0}>
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{bi("Date", "তারিখ")}</th>
                <th scope="col">{bi("Member Breakdown", "সদস্যভিত্তিক বিবরণ")}</th>
                <th scope="col" className="text-right">{bi("Entries", "এন্ট্রি")}</th>
                <th scope="col" className="text-right">{bi("Daily Total", "দিনের মোট")}</th>
                <th scope="col" className="text-right">{bi("Open", "দেখুন")}</th>
              </tr>
            </thead>
            <tbody>
              {!data || data.monthlyHistory.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-8" style={{ color: "var(--text-secondary)" }}>
                    {bi(
                      "No daily expenses recorded for this month yet.",
                      "এই মাসে এখনো কোনো দৈনিক খরচ লিপিবদ্ধ হয়নি।"
                    )}
                  </td>
                </tr>
              ) : (
                data.monthlyHistory.map((row) => (
                  <tr key={row.date}>
                    <th scope="row" className="font-semibold whitespace-nowrap">
                      {formatDateDisplay(row.date)}
                    </th>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        {row.members.map((m) => (
                          <span
                            key={m.memberId}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium border"
                            style={{
                              backgroundColor: "var(--bg-subtle)",
                              borderColor: "var(--border-default)",
                            }}
                          >
                            <span>{m.memberName}:</span>
                            <strong className="tabular-nums">{formatTaka(m.amount)}</strong>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="text-right tabular-nums">{row.entryCount}</td>
                    <td className="text-right font-bold tabular-nums">
                      {formatTaka(row.total)}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => handleDateChange(row.date)}
                        className="btn btn-secondary btn-sm"
                      >
                        {bi("Select", "নির্বাচন")}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Duplicate Prevention Confirmation Modal */}
      <ModalDialog
        open={Boolean(dupConflict)}
        onClose={() => setDupConflict(null)}
        title={bi("Existing Entries Found for This Date", "এই তারিখে আগে থেকেই এন্ট্রি রয়েছে")}
        description={bi(
          `Some members already have expenses recorded on ${formatDateDisplay(selectedDate)}.`,
          `${formatDateDisplay(selectedDate)} তারিখে কিছু সদস্যের খরচ ইতিমধ্যেই লিপিবদ্ধ আছে।`
        )}
      >
        {dupConflict && (
          <div className="space-y-4">
            <div
              className="p-3.5 rounded-xl border text-sm"
              style={{
                backgroundColor: "var(--warning-bg)",
                borderColor: "var(--warning-border)",
                color: "var(--warning)",
              }}
            >
              {bi("Existing records detected for:", "আগে থেকে রেকর্ড আছে:")}{" "}
              <strong>{dupConflict.duplicateMembers.join(", ")}</strong>.{" "}
              {bi(
                "Choose how you want to proceed to avoid accidental duplicates:",
                "ডুপ্লিকেট এড়াতে আপনি কীভাবে সংরক্ষণ করতে চান তা নির্বাচন করুন:"
              )}
            </div>
            <div className="flex flex-col sm:flex-row justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDupConflict(null)}
                className="btn btn-secondary"
              >
                {bi("Cancel", "বাতিল")}
              </button>
              <button
                type="button"
                disabled={savingBatch}
                onClick={() => submitBatch(dupConflict.entries, "replace_date", true)}
                className="btn btn-secondary"
              >
                {bi("Replace Date Entries", "আগের এন্ট্রি বদলান")}
              </button>
              <button
                type="button"
                disabled={savingBatch}
                onClick={() => submitBatch(dupConflict.entries, "append", true)}
                className="btn btn-primary"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{bi("Add as Additional Entry", "নতুন হিসেবে যোগ করুন")}</span>
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Edit Expense Modal */}
      <ModalDialog
        open={Boolean(editingEntry)}
        onClose={() => setEditingEntry(null)}
        title={bi("Edit Daily Expense", "দৈনিক খরচ সম্পাদনা")}
        description={
          editingEntry
            ? `${bi("Member:", "সদস্য:")} ${editingEntry.memberName}`
            : undefined
        }
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="edit-expense-amount" className="block text-sm font-semibold">
              {bi("Amount (৳)", "পরিমাণ (৳)")} <span aria-hidden="true">*</span>
            </label>
            <input
              id="edit-expense-amount"
              type="number"
              inputMode="decimal"
              min="0.01"
              step="0.01"
              required
              value={editAmount}
              onChange={(e) => setEditAmount(e.target.value)}
              className="w-full tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="edit-expense-date" className="block text-sm font-semibold">
              {bi("Date", "তারিখ")} <span aria-hidden="true">*</span>
            </label>
            <input
              id="edit-expense-date"
              type="date"
              required
              value={editDate}
              onChange={(e) => setEditDate(e.target.value)}
              className="w-full"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="edit-expense-note" className="block text-sm font-semibold">
              {bi("Note (optional)", "নোট (ঐচ্ছিক)")}
            </label>
            <input
              id="edit-expense-note"
              type="text"
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              className="w-full"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setEditingEntry(null)}
              className="btn btn-secondary"
            >
              {bi("Cancel", "বাতিল")}
            </button>
            <button type="submit" disabled={savingEdit} className="btn btn-primary">
              {savingEdit ? bi("Saving...", "সংরক্ষণ হচ্ছে...") : bi("Save Changes", "পরিবর্তন সংরক্ষণ")}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deletingEntry)}
        onClose={() => setDeletingEntry(null)}
        onConfirm={handleDeleteConfirm}
        loading={deleting}
        title={bi("Delete Daily Expense?", "দৈনিক খরচ মুছে ফেলবেন?")}
        message={
          deletingEntry
            ? bi(
                `Are you sure you want to delete ${deletingEntry.memberName}'s expense of ${formatTaka(deletingEntry.amount)} on ${formatDateDisplay(deletingEntry.date)}? All balances will update automatically.`,
                `${formatDateDisplay(deletingEntry.date)} তারিখে ${deletingEntry.memberName}-এর ${formatTaka(deletingEntry.amount)} খরচটি মুছে ফেলতে চান? সব ব্যালেন্স স্বয়ংক্রিয়ভাবে আপডেট হবে।`
              )
            : ""
        }
      />
    </div>
  );
}
