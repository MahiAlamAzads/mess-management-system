"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ModalDialog } from "@/components/ModalDialog";
import {
  PeriodOption,
  ScopeFilterValue,
  ScopeSelector,
  buildScopeQueryParams,
} from "@/components/ScopeSelector";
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
  amount: number;
  date: string;
  paymentMethod: string;
  reference: string | null;
  description: string | null;
  createdAt: string;
}

interface DepositsResponse {
  totalDeposits: number;
  deposits: DepositItem[];
  memberTotals: Array<{ memberId: string; memberName: string; total: number; count: number }>;
  members: Array<{ id: string; fullName: string; status: string }>;
  periods: PeriodOption[];
}

export default function DepositsPage() {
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

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DepositItem | null>(null);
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
  }, [scopeFilter, memberFilter, methodFilter]);

  useEffect(() => {
    loadDeposits();
  }, [loadDeposits]);

  const openAdd = () => {
    setEditing(null);
    const firstActive = data?.members.find((m) => m.status === "ACTIVE") ?? data?.members[0];
    setMemberId(firstActive?.id ?? "");
    setAmount("");
    setDate(getTodayISO());
    setPaymentMethod("CASH");
    setReference("");
    setDescription("");
    setModalOpen(true);
  };

  const openEdit = (d: DepositItem) => {
    setEditing(d);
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
          amount: Number(amount),
          date,
          paymentMethod,
          reference,
          description,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "Failed to save deposit." });
        return;
      }
      setModalOpen(false);
      setFeedback({
        type: "success",
        text: editing ? "Deposit updated successfully." : "Deposit recorded successfully.",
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
        setFeedback({ type: "error", text: json.error || "Failed to delete deposit." });
        return;
      }
      setDeletingItem(null);
      setFeedback({ type: "success", text: "Deposit deleted and balances recalculated." });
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
            Member Deposits (টাকা জমা)
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            Record cash, bKash, Nagad, Rocket, and bank deposits into the mess fund.
          </p>
        </div>

        <button type="button" onClick={openAdd} className="btn btn-primary">
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Deposit</span>
        </button>
      </div>

      <ToastBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Filters & Total */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {data && (
            <ScopeSelector
              value={scopeFilter}
              onChange={setScopeFilter}
              periods={data.periods}
            />
          )}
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

        <div
          className="px-4 py-2.5 rounded-xl border flex items-center gap-3"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
          }}
        >
          <Wallet className="w-5 h-5" style={{ color: "var(--accent-text)" }} aria-hidden="true" />
          <div>
            <div className="text-xs font-semibold uppercase" style={{ color: "var(--accent-text)" }}>
              Total Deposits
            </div>
            <div
              className="text-xl font-extrabold tabular-nums"
              style={{ color: "var(--accent-text)" }}
            >
              {formatTaka(data?.totalDeposits ?? 0)}
            </div>
          </div>
        </div>
      </div>

      {/* Member-wise Deposit Summary */}
      {data && data.memberTotals.length > 0 && (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" aria-label="Member-wise deposit totals">
          {data.memberTotals.map((mt) => (
            <div key={mt.memberId} className="card p-4 flex items-center justify-between gap-3">
              <div>
                <div className="font-bold text-sm">{mt.memberName}</div>
                <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  {mt.count} deposit{mt.count === 1 ? "" : "s"}
                </div>
              </div>
              <div
                className="text-lg font-extrabold tabular-nums"
                style={{ color: "var(--accent-text)" }}
              >
                {formatTaka(mt.total)}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Deposits History Table */}
      <div className="table-wrapper" role="region" aria-label="Deposit history" tabIndex={0}>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Member</th>
              <th scope="col">Method</th>
              <th scope="col">Reference / Note</th>
              <th scope="col" className="text-right">Deposit Amount</th>
              <th scope="col" className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {!data || data.deposits.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center py-8" style={{ color: "var(--text-secondary)" }}>
                  {loading ? "Loading deposits..." : "No deposits recorded for this filter."}
                </td>
              </tr>
            ) : (
              data.deposits.map((d) => (
                <tr key={d.id}>
                  <td className="whitespace-nowrap">{formatDateDisplay(d.date)}</td>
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
                    style={{ color: "var(--accent-text)" }}
                  >
                    +{formatTaka(d.amount)}
                  </td>
                  <td className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(d)}
                        className="btn btn-secondary btn-sm"
                        aria-label={`Edit deposit for ${d.memberName}`}
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingItem(d)}
                        className="btn btn-ghost btn-sm"
                        style={{ color: "var(--danger)" }}
                        aria-label={`Delete deposit for ${d.memberName}`}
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

      {/* Add / Edit Deposit Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Deposit" : "Add Member Deposit (টাকা জমা)"}
      >
        <form onSubmit={handleSave} className="space-y-4">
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
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="dep-amount" className="block text-sm font-semibold">
                Amount (৳) <span aria-hidden="true">*</span>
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
                placeholder="e.g., 2000"
                className="w-full tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="dep-date" className="block text-sm font-semibold">
                Deposit Date <span aria-hidden="true">*</span>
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
              Note / Description (optional)
            </label>
            <input
              id="dep-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., December mess advance"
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
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? "Saving..." : editing ? "Save Changes" : "Record Deposit"}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Deposit Record?"
        message={
          deletingItem
            ? `Delete ${deletingItem.memberName}'s deposit of ${formatTaka(deletingItem.amount)} from ${formatDateDisplay(deletingItem.date)}? This will immediately reduce their balance.`
            : ""
        }
      />
    </div>
  );
}
