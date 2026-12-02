"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserMinus,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ModalDialog } from "@/components/ModalDialog";
import { StatusBadge } from "@/components/StatusBadge";
import { FeedbackMessage, ToastBanner } from "@/components/ToastBanner";
import { formatDateDisplay, formatTaka, getTodayISO } from "@/lib/money";

interface MemberRow {
  id: string;
  fullName: string;
  phone: string | null;
  joiningDate: string;
  status: "ACTIVE" | "INACTIVE";
  initialBalance: number;
  totalDeposited: number;
  totalDailySpent: number;
  totalFines: number;
  totalFinesPaid: number;
  outstandingFines: number;
  availableBalance: number;
}

export default function MembersPage() {
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberRow | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [joiningDate, setJoiningDate] = useState(getTodayISO());
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [initialBalance, setInitialBalance] = useState("0");
  const [saving, setSaving] = useState(false);

  // Delete confirmation
  const [deletingMember, setDeletingMember] = useState<MemberRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ scope: "all" });
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(`/api/members?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "Failed to load members." });
        return;
      }
      setMembers(json.members || []);
    } catch {
      setFeedback({ type: "error", text: "Network error while loading members." });
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadMembers();
    }, 150);
    return () => clearTimeout(t);
  }, [loadMembers]);

  const openAddModal = () => {
    setEditingMember(null);
    setFullName("");
    setPhone("");
    setJoiningDate(getTodayISO());
    setStatus("ACTIVE");
    setInitialBalance("0");
    setModalOpen(true);
  };

  const openEditModal = (m: MemberRow) => {
    setEditingMember(m);
    setFullName(m.fullName);
    setPhone(m.phone ?? "");
    setJoiningDate(m.joiningDate);
    setStatus(m.status);
    setInitialBalance(String(m.initialBalance));
    setModalOpen(true);
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        fullName,
        phone,
        joiningDate,
        status,
        initialBalance: Number(initialBalance || 0),
      };
      const url = editingMember ? `/api/members/${editingMember.id}` : "/api/members";
      const method = editingMember ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "Failed to save member." });
        return;
      }
      setModalOpen(false);
      setFeedback({
        type: "success",
        text: editingMember
          ? `Updated member "${fullName}".`
          : `Added new member "${fullName}".`,
      });
      await loadMembers();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (m: MemberRow) => {
    const nextStatus = m.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    const res = await fetch(`/api/members/${m.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: json.error || "Failed to update status." });
      return;
    }
    setFeedback({
      type: "success",
      text: `${m.fullName} marked as ${nextStatus === "ACTIVE" ? "Active" : "Inactive"}.`,
    });
    await loadMembers();
  };

  const handleDeleteConfirm = async () => {
    if (!deletingMember) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/members/${deletingMember.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setDeletingMember(null);
        setFeedback({ type: "error", text: json.error || "Cannot delete member." });
        return;
      }
      setDeletingMember(null);
      setFeedback({
        type: "success",
        text: `Removed member "${deletingMember.fullName}".`,
      });
      await loadMembers();
    } finally {
      setDeleting(false);
    }
  };

  const activeCount = members.filter((m) => m.status === "ACTIVE").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Members
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            Manage mess members, status, opening balances, and individual financial ledgers.
          </p>
        </div>

        <button type="button" onClick={openAddModal} className="btn btn-primary">
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Member</span>
        </button>
      </div>

      <ToastBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Search & Filter Bar */}
      <search>
        <div className="card p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
              aria-hidden="true"
            />
            <label htmlFor="member-search" className="sr-only">
              Search members by name or phone
            </label>
            <input
              id="member-search"
              type="search"
              placeholder="Search by full name or phone number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full !pl-10"
            />
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="member-status-filter" className="sr-only">
              Filter by status
            </label>
            <select
              id="member-status-filter"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")
              }
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active Only</option>
              <option value="INACTIVE">Inactive Only</option>
            </select>
            <span
              className="text-xs font-semibold px-3 py-2 rounded-lg whitespace-nowrap"
              style={{ backgroundColor: "var(--bg-subtle)", color: "var(--text-secondary)" }}
            >
              {activeCount} Active / {members.length} Shown
            </span>
          </div>
        </div>
      </search>

      {/* Members Table */}
      <div className="table-wrapper" role="region" aria-label="Members directory" tabIndex={0}>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Member</th>
              <th scope="col">Joined</th>
              <th scope="col">Status</th>
              <th scope="col" className="text-right">Deposited</th>
              <th scope="col" className="text-right">Daily Spent</th>
              <th scope="col" className="text-right">Fine Due</th>
              <th scope="col" className="text-right">Available Balance</th>
              <th scope="col" className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {members.length === 0 ? (
              <tr>
                <td colSpan={8} className="text-center py-10" style={{ color: "var(--text-secondary)" }}>
                  {loading ? "Loading members..." : "No members match your filter."}
                </td>
              </tr>
            ) : (
              members.map((m) => (
                <tr key={m.id}>
                  <th scope="row">
                    <div>
                      <Link
                        href={`/members/${m.id}`}
                        className="font-bold hover:underline inline-flex items-center gap-1"
                        style={{ color: "var(--text-primary)" }}
                      >
                        <span>{m.fullName}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                      {m.phone && (
                        <div
                          className="text-xs flex items-center gap-1 mt-0.5 font-normal"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          <Phone className="w-3 h-3" aria-hidden="true" />
                          <span>{m.phone}</span>
                        </div>
                      )}
                    </div>
                  </th>
                  <td className="whitespace-nowrap">{formatDateDisplay(m.joiningDate)}</td>
                  <td>
                    <StatusBadge
                      variant={m.status === "ACTIVE" ? "active" : "inactive"}
                      label={m.status === "ACTIVE" ? "Active" : "Inactive"}
                    />
                  </td>
                  <td className="text-right tabular-nums">{formatTaka(m.totalDeposited)}</td>
                  <td className="text-right tabular-nums">{formatTaka(m.totalDailySpent)}</td>
                  <td className="text-right tabular-nums">
                    <span
                      style={{
                        color:
                          m.outstandingFines > 0 ? "var(--danger)" : "var(--text-secondary)",
                      }}
                      className={m.outstandingFines > 0 ? "font-semibold" : ""}
                    >
                      {formatTaka(m.outstandingFines)}
                    </span>
                  </td>
                  <td className="text-right font-bold tabular-nums">
                    <span
                      style={{
                        color:
                          m.availableBalance < 0
                            ? "var(--danger)"
                            : "var(--accent-text)",
                      }}
                    >
                      {formatTaka(m.availableBalance)}
                    </span>
                  </td>
                  <td className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Link
                        href={`/members/${m.id}`}
                        className="btn btn-secondary btn-sm"
                      >
                        Ledger
                      </Link>
                      <button
                        type="button"
                        onClick={() => openEditModal(m)}
                        className="btn btn-ghost btn-sm !px-2"
                        aria-label={`Edit ${m.fullName}`}
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(m)}
                        className="btn btn-ghost btn-sm !px-2"
                        aria-label={
                          m.status === "ACTIVE"
                            ? `Deactivate ${m.fullName}`
                            : `Activate ${m.fullName}`
                        }
                        title={m.status === "ACTIVE" ? "Deactivate" : "Activate"}
                      >
                        {m.status === "ACTIVE" ? (
                          <UserMinus className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <UserCheck className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingMember(m)}
                        className="btn btn-ghost btn-sm !px-2"
                        style={{ color: "var(--danger)" }}
                        aria-label={`Remove ${m.fullName}`}
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Member Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingMember ? "Edit Member" : "Add New Member"}
        description="Maintain accurate member profiles for mess ledger tracking."
      >
        <form onSubmit={handleSaveMember} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="member-fullname" className="block text-sm font-semibold">
              Full Name <span aria-hidden="true">*</span>
            </label>
            <input
              id="member-fullname"
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Mahi Alam"
              className="w-full"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="member-phone" className="block text-sm font-semibold">
              Phone Number (optional)
            </label>
            <input
              id="member-phone"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g., 01711-000000"
              className="w-full"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="member-joining-date" className="block text-sm font-semibold">
                Joining Date <span aria-hidden="true">*</span>
              </label>
              <input
                id="member-joining-date"
                type="date"
                required
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="w-full"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="member-status" className="block text-sm font-semibold">
                Status
              </label>
              <select
                id="member-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE")}
                className="w-full"
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="member-initial-balance" className="block text-sm font-semibold">
              Initial Balance (৳, optional)
            </label>
            <input
              id="member-initial-balance"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={initialBalance}
              onChange={(e) => setInitialBalance(e.target.value)}
              className="w-full tabular-nums"
            />
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Carry-forward opening credit when the member joins the mess.
            </p>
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
              {saving
                ? "Saving..."
                : editingMember
                  ? "Save Changes"
                  : "Add Member"}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deletingMember)}
        onClose={() => setDeletingMember(null)}
        onConfirm={handleDeleteConfirm}
        loading={deleting}
        title="Remove Member?"
        message={
          deletingMember
            ? `Remove "${deletingMember.fullName}" permanently? Note: members with existing financial records cannot be deleted — deactivate them instead to preserve mess history.`
            : ""
        }
        confirmLabel="Remove Member"
      />
    </div>
  );
}
