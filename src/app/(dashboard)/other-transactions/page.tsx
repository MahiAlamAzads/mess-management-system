"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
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
  EXPENSE_CATEGORY_LABELS,
  formatDateDisplay,
  formatTaka,
  getCurrentMonthISO,
  getExpenseCategoryLabel,
  getTodayISO,
} from "@/lib/money";

interface OtherTxItem {
  id: string;
  type: "EXPENSE" | "INCOME";
  title: string;
  amount: number;
  date: string;
  category: string;
  categoryLabel: string;
  description: string | null;
  paidByMemberId: string | null;
  paidByMemberName: string | null;
}

interface OtherTxResponse {
  summary: {
    totalSharedExpenses: number;
    totalOtherIncome: number;
    netShared: number;
    count: number;
  };
  categoryBreakdown: Array<{ category: string; label: string; amount: number }>;
  transactions: OtherTxItem[];
  members: Array<{ id: string; fullName: string; status: string }>;
  periods: PeriodOption[];
}

export default function OtherTransactionsPage() {
  const { lang, bi } = useLang();
  const [data, setData] = useState<OtherTxResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const [scopeFilter, setScopeFilter] = useState<ScopeFilterValue>({
    mode: "all",
    periodId: "",
    month: getCurrentMonthISO(),
  });
  const [typeFilter, setTypeFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [search, setSearch] = useState("");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<OtherTxItem | null>(null);
  const [type, setType] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(getTodayISO());
  const [category, setCategory] = useState("GROCERY");
  const [description, setDescription] = useState("");
  const [paidByMemberId, setPaidByMemberId] = useState("");
  const [saving, setSaving] = useState(false);

  const [deletingItem, setDeletingItem] = useState<OtherTxItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = buildScopeQueryParams(scopeFilter);
      if (typeFilter) params.set("type", typeFilter);
      if (categoryFilter) params.set("category", categoryFilter);
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(`/api/other-transactions?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "Failed to load records." });
        return;
      }
      setData(json);
    } catch {
      setFeedback({ type: "error", text: "Network error while loading records." });
    } finally {
      setLoading(false);
    }
  }, [scopeFilter, typeFilter, categoryFilter, search]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadData();
    }, 150);
    return () => clearTimeout(t);
  }, [loadData]);

  const openAdd = (defaultType: "EXPENSE" | "INCOME") => {
    setEditing(null);
    setType(defaultType);
    setTitle("");
    setAmount("");
    setDate(getTodayISO());
    setCategory(defaultType === "INCOME" ? "OTHER_INCOME" : "GROCERY");
    setDescription("");
    setPaidByMemberId("");
    setModalOpen(true);
  };

  const openEdit = (item: OtherTxItem) => {
    setEditing(item);
    setType(item.type);
    setTitle(item.title);
    setAmount(String(item.amount));
    setDate(item.date);
    setCategory(item.category);
    setDescription(item.description ?? "");
    setPaidByMemberId(item.paidByMemberId ?? "");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const url = editing
        ? `/api/other-transactions/${editing.id}`
        : "/api/other-transactions";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          title,
          amount: Number(amount),
          date,
          category,
          description,
          paidByMemberId: paidByMemberId || null,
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
          ? bi("Record updated.", "রেকর্ড আপডেট হয়েছে।")
          : bi("Record added to mess ledger.", "মেস লেজারে রেকর্ড যোগ হয়েছে।"),
      });
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingItem) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/other-transactions/${deletingItem.id}`, {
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
        text: bi("Record deleted.", "রেকর্ড মুছে ফেলা হয়েছে।"),
      });
      await loadData();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {bi("Shared Expenses & Other Income", "শেয়ার্ড খরচ ও অন্যান্য আয়")}
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            {bi(
              "Track grocery shopping, electricity, gas, internet, water, cleaning bills, and miscellaneous income.",
              "বাজার, বিদ্যুৎ, গ্যাস, ইন্টারনেট, পানি, পরিচ্ছন্নতা বিল এবং অন্যান্য আয়ের হিসাব রাখুন।"
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openAdd("EXPENSE")}
            className="btn btn-primary"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{bi("Add Shared Expense", "শেয়ার্ড খরচ যোগ")}</span>
          </button>
          <button
            type="button"
            onClick={() => openAdd("INCOME")}
            className="btn btn-secondary"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{bi("Add Other Income", "অন্যান্য আয় যোগ")}</span>
          </button>
        </div>
      </div>

      <ToastBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase" style={{ color: "var(--text-secondary)" }}>
            {bi("Total Shared Expenses", "মোট শেয়ার্ড খরচ")}
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums" style={{ color: "var(--danger)" }}>
            {formatTaka(data?.summary.totalSharedExpenses ?? 0)}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase" style={{ color: "var(--text-secondary)" }}>
            {bi("Total Other Income", "মোট অন্যান্য আয়")}
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums" style={{ color: "var(--accent-text)" }}>
            {formatTaka(data?.summary.totalOtherIncome ?? 0)}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase" style={{ color: "var(--text-secondary)" }}>
            {bi("Records Count", "মোট এন্ট্রি")}
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums">
            {data?.summary.count ?? 0}
          </div>
        </div>
      </div>

      {/* Category Breakdown Pills */}
      {data && data.categoryBreakdown.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {data.categoryBreakdown.map((c) => (
            <div
              key={c.category}
              className="px-3.5 py-2 rounded-xl border text-sm flex items-center gap-2"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-default)",
              }}
            >
              <span style={{ color: "var(--text-secondary)" }}>
                {getExpenseCategoryLabel(c.category, lang)}:
              </span>
              <strong className="tabular-nums">{formatTaka(c.amount)}</strong>
            </div>
          ))}
        </div>
      )}

      {/* Filter Bar */}
      <search>
        <div className="flex flex-wrap items-center gap-2">
          {data && (
            <ScopeSelector
              value={scopeFilter}
              onChange={setScopeFilter}
              periods={data.periods}
            />
          )}
          <div className="relative min-w-[200px] flex-1">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label={bi("Search shared transactions", "শেয়ার্ড লেনদেন খুঁজুন")}
              placeholder={bi(
                "Search title, description, or payer...",
                "শিরোনাম, বিবরণ বা পরিশোধকারী খুঁজুন..."
              )}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full !pl-9 !min-h-[42px] text-sm"
            />
          </div>
          <select
            aria-label={bi("Filter by type", "ধরন অনুযায়ী ফিল্টার")}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="!min-h-[42px] text-sm"
          >
            <option value="">{bi("All Types", "সব ধরন")}</option>
            <option value="EXPENSE">{bi("Shared Expenses", "শেয়ার্ড খরচ")}</option>
            <option value="INCOME">{bi("Other Income", "অন্যান্য আয়")}</option>
          </select>
          <select
            aria-label={bi("Filter by category", "ক্যাটাগরি অনুযায়ী ফিল্টার")}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="!min-h-[42px] text-sm"
          >
            <option value="">{bi("All Categories", "সব ক্যাটাগরি")}</option>
            {Object.keys(EXPENSE_CATEGORY_LABELS).map((k) => (
              <option key={k} value={k}>
                {getExpenseCategoryLabel(k, lang)}
              </option>
            ))}
          </select>
        </div>
      </search>

      {/* Table */}
      <div className="table-wrapper" role="region" aria-label={bi("Shared expenses and other income", "শেয়ার্ড খরচ ও অন্যান্য আয়")} tabIndex={0}>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">{bi("Date", "তারিখ")}</th>
              <th scope="col">{bi("Type", "ধরন")}</th>
              <th scope="col">{bi("Title & Description", "শিরোনাম ও বিবরণ")}</th>
              <th scope="col">{bi("Category", "ক্যাটাগরি")}</th>
              <th scope="col">{bi("Paid By", "পরিশোধকারী")}</th>
              <th scope="col" className="text-right">{bi("Amount", "পরিমাণ")}</th>
              <th scope="col" className="text-right">{bi("Actions", "অ্যাকশন")}</th>
            </tr>
          </thead>
          <tbody>
            {!data || data.transactions.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-8" style={{ color: "var(--text-secondary)" }}>
                  {loading
                    ? bi("Loading records...", "তথ্য লোড হচ্ছে...")
                    : bi("No shared expenses or income found.", "কোনো শেয়ার্ড খরচ বা আয় পাওয়া যায়নি।")}
                </td>
              </tr>
            ) : (
              data.transactions.map((item) => (
                <tr key={item.id}>
                  <td className="whitespace-nowrap">{formatDateDisplay(item.date)}</td>
                  <td>
                    <StatusBadge
                      variant={item.type === "INCOME" ? "in" : "out"}
                      label={
                        item.type === "INCOME"
                          ? bi("Income", "আয়")
                          : bi("Expense", "খরচ")
                      }
                    />
                  </td>
                  <th scope="row">
                    <div className="font-semibold">{item.title}</div>
                    {item.description && (
                      <div className="text-xs font-normal mt-0.5" style={{ color: "var(--text-secondary)" }}>
                        {item.description}
                      </div>
                    )}
                  </th>
                  <td>
                    <span
                      className="inline-block px-2.5 py-0.5 rounded-md text-xs font-semibold border"
                      style={{
                        backgroundColor: "var(--bg-subtle)",
                        borderColor: "var(--border-default)",
                      }}
                    >
                      {getExpenseCategoryLabel(item.category, lang)}
                    </span>
                  </td>
                  <td style={{ color: "var(--text-secondary)" }}>
                    {item.paidByMemberName ?? bi("Mess Fund", "মেস ফান্ড")}
                  </td>
                  <td
                    className="text-right font-bold tabular-nums whitespace-nowrap"
                    style={{
                      color:
                        item.type === "INCOME" ? "var(--accent-text)" : "var(--danger)",
                    }}
                  >
                    {item.type === "INCOME" ? "+" : "−"}
                    {formatTaka(item.amount)}
                  </td>
                  <td className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="btn btn-secondary btn-sm"
                        aria-label={bi(`Edit ${item.title}`, `${item.title} সম্পাদনা`)}
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{bi("Edit", "সম্পাদনা")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingItem(item)}
                        className="btn btn-ghost btn-sm"
                        style={{ color: "var(--danger)" }}
                        aria-label={bi(`Delete ${item.title}`, `${item.title} মুছুন`)}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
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
            ? bi("Edit Shared Transaction", "শেয়ার্ড লেনদেন সম্পাদনা")
            : type === "INCOME"
              ? bi("Add Other Income", "অন্যান্য আয় যোগ করুন")
              : bi("Add Shared Mess Expense", "শেয়ার্ড মেস খরচ যোগ করুন")
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="oth-type" className="block text-sm font-semibold">
                {bi("Type", "ধরন")}
              </label>
              <select
                id="oth-type"
                value={type}
                onChange={(e) => setType(e.target.value as "EXPENSE" | "INCOME")}
                className="w-full"
              >
                <option value="EXPENSE">{bi("Shared Expense", "শেয়ার্ড খরচ")}</option>
                <option value="INCOME">{bi("Other Income", "অন্যান্য আয়")}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="oth-category" className="block text-sm font-semibold">
                {bi("Category", "ক্যাটাগরি")}
              </label>
              <select
                id="oth-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full"
              >
                {Object.keys(EXPENSE_CATEGORY_LABELS).map((k) => (
                  <option key={k} value={k}>
                    {getExpenseCategoryLabel(k, lang)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="oth-title" className="block text-sm font-semibold">
              {bi("Title", "শিরোনাম")} <span aria-hidden="true">*</span>
            </label>
            <input
              id="oth-title"
              type="text"
              required
              minLength={2}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={bi(
                "e.g., DESCO Electricity Bill, Kitchen Gas",
                "যেমন: বিদ্যুৎ বিল, গ্যাস সিলিন্ডার, বাজার"
              )}
              className="w-full"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="oth-amount" className="block text-sm font-semibold">
                {bi("Amount (৳)", "পরিমাণ (৳)")} <span aria-hidden="true">*</span>
              </label>
              <input
                id="oth-amount"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="oth-date" className="block text-sm font-semibold">
                {bi("Date", "তারিখ")} <span aria-hidden="true">*</span>
              </label>
              <input
                id="oth-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="oth-paidby" className="block text-sm font-semibold">
              {bi("Paid By (optional)", "পরিশোধকারী (ঐচ্ছিক)")}
            </label>
            <select
              id="oth-paidby"
              value={paidByMemberId}
              onChange={(e) => setPaidByMemberId(e.target.value)}
              className="w-full"
            >
              <option value="">
                {bi("Mess Fund (No specific member)", "মেস ফান্ড (কোনো নির্দিষ্ট সদস্য নয়)")}
              </option>
              {data?.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="oth-desc" className="block text-sm font-semibold">
              {bi("Description (optional)", "বিবরণ (ঐচ্ছিক)")}
            </label>
            <textarea
              id="oth-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={bi(
                "Bill details, meter number, receipt note...",
                "বিলের বিস্তারিত, মিটার নম্বর বা রসিদ নোট..."
              )}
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
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving
                ? bi("Saving...", "সংরক্ষণ হচ্ছে...")
                : editing
                  ? bi("Save Changes", "পরিবর্তন সংরক্ষণ")
                  : bi("Save Record", "সংরক্ষণ করুন")}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title={bi("Delete Transaction?", "লেনদেনটি মুছে ফেলবেন?")}
        message={
          deletingItem
            ? bi(
                `Delete "${deletingItem.title}" (${formatTaka(deletingItem.amount)}) from ${formatDateDisplay(deletingItem.date)}?`,
                `${formatDateDisplay(deletingItem.date)} তারিখের "${deletingItem.title}" (${formatTaka(deletingItem.amount)}) মুছে ফেলতে চান?`
              )
            : ""
        }
      />
    </div>
  );
}
