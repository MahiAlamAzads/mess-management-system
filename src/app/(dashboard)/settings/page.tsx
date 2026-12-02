"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarRange, CheckCircle2, Eye, EyeOff, KeyRound, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { LanguageToggle, useLang } from "@/components/LanguageProvider";
import { ModalDialog } from "@/components/ModalDialog";
import { StatusBadge } from "@/components/StatusBadge";
import { ThemeToggle } from "@/components/ThemeToggle";
import { FeedbackMessage, ToastBanner } from "@/components/ToastBanner";
import { formatDateDisplay, getTodayISO } from "@/lib/money";

interface PeriodItem {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  notes: string | null;
}

export default function SettingsPage() {
  const { bi } = useLang();
  const [periods, setPeriods] = useState<PeriodItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  // Add Period modal
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState(getTodayISO().slice(0, 8) + "01");
  const [endDate, setEndDate] = useState(getTodayISO());
  const [isActive, setIsActive] = useState(true);
  const [notes, setNotes] = useState("");
  const [savingPeriod, setSavingPeriod] = useState(false);

  const [deletingPeriod, setDeletingPeriod] = useState<PeriodItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Password change
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [savingPass, setSavingPass] = useState(false);

  const loadPeriods = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/periods");
      const json = await res.json();
      if (res.ok) {
        setPeriods(json.periods || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPeriods();
  }, [loadPeriods]);

  const handleCreatePeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPeriod(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/periods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, startDate, endDate, isActive, notes }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "Failed to create period." });
        return;
      }
      setModalOpen(false);
      setName("");
      setNotes("");
      setFeedback({
        type: "success",
        text: bi(
          `Created mess billing period "${name}".`,
          `"${name}" বিলিং পিরিয়ড তৈরি হয়েছে।`
        ),
      });
      await loadPeriods();
    } finally {
      setSavingPeriod(false);
    }
  };

  const handleSetActive = async (period: PeriodItem) => {
    const res = await fetch(`/api/periods/${period.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: true }),
    });
    if (res.ok) {
      setFeedback({
        type: "success",
        text: bi(
          `"${period.name}" is now the active mess period.`,
          `"${period.name}" এখন সক্রিয় মেস পিরিয়ড।`
        ),
      });
      await loadPeriods();
    }
  };

  const handleDeletePeriod = async () => {
    if (!deletingPeriod) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/periods/${deletingPeriod.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDeletingPeriod(null);
        setFeedback({
          type: "success",
          text: bi("Billing period deleted.", "বিলিং পিরিয়ড মুছে ফেলা হয়েছে।"),
        });
        await loadPeriods();
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword !== confirmPassword) {
      setFeedback({
        type: "error",
        text: bi("New passwords do not match.", "নতুন পাসওয়ার্ড দুটি মেলেনি।"),
      });
      return;
    }
    setSavingPass(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error || bi("Failed to update password.", "পাসওয়ার্ড পরিবর্তন করা যায়নি।"),
        });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setFeedback({
        type: "success",
        text: bi("Admin password updated successfully.", "অ্যাডমিন পাসওয়ার্ড সফলভাবে পরিবর্তিত হয়েছে।"),
      });
    } finally {
      setSavingPass(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
          {bi("Settings & Mess Periods", "সেটিংস ও মেস মাস")}
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
          {bi(
            "Configure custom mess billing months (e.g., 1st–31st or 25th–24th), language, theme preferences, and admin security.",
            "মেসের মাসিক বিলিং সময়কাল, ভাষা (বাংলা / English), থিম এবং অ্যাডমিন পাসওয়ার্ড পরিবর্তন করুন।"
          )}
        </p>
      </div>

      <ToastBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Configurable Mess Months / Billing Periods */}
      <section className="card p-5 sm:p-6 space-y-4" aria-labelledby="periods-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="periods-heading" className="text-lg font-bold flex items-center gap-2">
              <CalendarRange className="w-5 h-5" style={{ color: "var(--accent)" }} aria-hidden="true" />
              <span>
                {bi("Configurable Mess Months & Billing Periods", "মেসের মাস ও বিলিং সময়কাল")}
              </span>
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              {bi(
                "Define standard monthly cycles or custom billing date ranges. Balances carry forward automatically.",
                "সাধারণ মাসিক বা কাস্টম তারিখের বিলিং সময়কাল নির্ধারণ করুন। ব্যালেন্স স্বয়ংক্রিয়ভাবে পরের মাসে যাবে।"
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="btn btn-primary btn-sm"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{bi("New Billing Period", "নতুন বিলিং পিরিয়ড")}</span>
          </button>
        </div>

        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{bi("Period Name", "পিরিয়ডের নাম")}</th>
                <th scope="col">{bi("Date Range", "তারিখের ব্যাপ্তি")}</th>
                <th scope="col">{bi("Status", "অবস্থা")}</th>
                <th scope="col">{bi("Notes", "নোট")}</th>
                <th scope="col" className="text-right">{bi("Actions", "অ্যাকশন")}</th>
              </tr>
            </thead>
            <tbody>
              {periods.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-8" style={{ color: "var(--text-secondary)" }}>
                    {loading
                      ? bi("Loading periods...", "পিরিয়ড লোড হচ্ছে...")
                      : bi(
                          "No custom periods configured yet. Create one to scope dashboard and reports.",
                          "এখনো কোনো কাস্টম পিরিয়ড তৈরি করা হয়নি। ড্যাশবোর্ড ও রিপোর্টের জন্য নতুন পিরিয়ড তৈরি করুন।"
                        )}
                  </td>
                </tr>
              ) : (
                periods.map((p) => (
                  <tr key={p.id}>
                    <th scope="row" className="font-semibold">{p.name}</th>
                    <td className="whitespace-nowrap">
                      {formatDateDisplay(p.startDate)} – {formatDateDisplay(p.endDate)}
                    </td>
                    <td>
                      <StatusBadge
                        variant={p.isActive ? "active" : "inactive"}
                        label={
                          p.isActive
                            ? bi("Active Default", "সক্রিয়")
                            : bi("Archived", "আর্কাইভড")
                        }
                      />
                    </td>
                    <td style={{ color: "var(--text-secondary)" }}>{p.notes || "—"}</td>
                    <td className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {!p.isActive && (
                          <button
                            type="button"
                            onClick={() => handleSetActive(p)}
                            className="btn btn-secondary btn-sm"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{bi("Set Active", "সক্রিয় করুন")}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeletingPeriod(p)}
                          className="btn btn-ghost btn-sm"
                          style={{ color: "var(--danger)" }}
                          aria-label={bi(`Delete period ${p.name}`, `${p.name} মুছুন`)}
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
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Appearance & Language Settings */}
        <section className="card p-5 sm:p-6 space-y-5" aria-labelledby="appearance-heading">
          <div>
            <h2 id="appearance-heading" className="text-lg font-bold">
              {bi("Language & Appearance", "ভাষা ও থিম")}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              {bi(
                "Switch between English and Bangla across the interface and exported PDF/Excel reports, or pin Light / Dark mode.",
                "সম্পূর্ণ অ্যাপ ও PDF/Excel রিপোর্টের ভাষা (বাংলা / English) এবং লাইট/ডার্ক থিম পরিবর্তন করুন।"
              )}
            </p>
          </div>
          <LanguageToggle mode="segmented" />
          <ThemeToggle mode="tri-state" />
        </section>

        {/* Admin Password Update */}
        <section className="card p-5 sm:p-6 space-y-4" aria-labelledby="security-heading">
          <div>
            <h2 id="security-heading" className="text-lg font-bold flex items-center gap-2">
              <KeyRound className="w-5 h-5" style={{ color: "var(--accent)" }} aria-hidden="true" />
              <span>{bi("Admin Security", "অ্যাডমিন নিরাপত্তা")}</span>
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              {bi(
                "Update your administrator login password.",
                "আপনার অ্যাডমিন লগইন পাসওয়ার্ড পরিবর্তন করুন।"
              )}
            </p>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="cur-pass" className="block text-sm font-semibold">
                {bi("Current Password", "বর্তমান পাসওয়ার্ড")}
              </label>
              <div className="relative">
                <input
                  id="cur-pass"
                  type={showCurrentPass ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full !pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPass((v) => !v)}
                  aria-pressed={showCurrentPass}
                  aria-label={
                    showCurrentPass
                      ? bi("Hide current password", "বর্তমান পাসওয়ার্ড লুকান")
                      : bi("Show current password", "বর্তমান পাসওয়ার্ড দেখুন")
                  }
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-lg hover:opacity-80 cursor-pointer"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {showCurrentPass ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="new-pass" className="block text-sm font-semibold">
                {bi("New Password (8+ characters)", "নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)")}
              </label>
              <div className="relative">
                <input
                  id="new-pass"
                  type={showNewPass ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full !pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPass((v) => !v)}
                  aria-pressed={showNewPass}
                  aria-label={
                    showNewPass
                      ? bi("Hide new password", "নতুন পাসওয়ার্ড লুকান")
                      : bi("Show new password", "নতুন পাসওয়ার্ড দেখুন")
                  }
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-lg hover:opacity-80 cursor-pointer"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {showNewPass ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="confirm-pass" className="block text-sm font-semibold">
                {bi("Confirm New Password", "নতুন পাসওয়ার্ড নিশ্চিত করুন")}
              </label>
              <div className="relative">
                <input
                  id="confirm-pass"
                  type={showConfirmPass ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full !pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPass((v) => !v)}
                  aria-pressed={showConfirmPass}
                  aria-label={
                    showConfirmPass
                      ? bi("Hide confirm password", "নিশ্চিত পাসওয়ার্ড লুকান")
                      : bi("Show confirm password", "নিশ্চিত পাসওয়ার্ড দেখুন")
                  }
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-lg hover:opacity-80 cursor-pointer"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {showConfirmPass ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button type="submit" disabled={savingPass} className="btn btn-primary">
              {savingPass
                ? bi("Updating...", "আপডেট হচ্ছে...")
                : bi("Update Password", "পাসওয়ার্ড পরিবর্তন করুন")}
            </button>
          </form>
        </section>
      </div>

      {/* New Period Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={bi("Create Mess Billing Period", "নতুন মেস বিলিং পিরিয়ড তৈরি করুন")}
        description={bi(
          "Configure a monthly or custom billing window for calculating mess summaries.",
          "মেসের হিসাব-নিকাশের জন্য মাসিক বা কাস্টম তারিখের সময়কাল নির্ধারণ করুন।"
        )}
      >
        <form onSubmit={handleCreatePeriod} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="period-name" className="block text-sm font-semibold">
              {bi("Period Name", "পিরিয়ডের নাম")} <span aria-hidden="true">*</span>
            </label>
            <input
              id="period-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={bi(
                "e.g., January 2027 or Dec 15 – Jan 14",
                "যেমন: জানুয়ারি ২০২৭ বা ১৫ ডিসে – ১৪ জানু"
              )}
              className="w-full"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="period-start" className="block text-sm font-semibold">
                {bi("Start Date", "শুরুর তারিখ")} <span aria-hidden="true">*</span>
              </label>
              <input
                id="period-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="period-end" className="block text-sm font-semibold">
                {bi("End Date", "শেষের তারিখ")} <span aria-hidden="true">*</span>
              </label>
              <input
                id="period-end"
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="period-notes" className="block text-sm font-semibold">
              {bi("Notes (optional)", "নোট (ঐচ্ছিক)")}
            </label>
            <input
              id="period-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={bi("Optional description", "ঐচ্ছিক বিবরণ")}
              className="w-full"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <input
              id="period-active"
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="!min-h-0 w-5 h-5"
            />
            <label htmlFor="period-active" className="text-sm font-medium">
              {bi("Set as the active default mess period", "ডিফল্ট সক্রিয় মেস পিরিয়ড হিসেবে সেট করুন")}
            </label>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="btn btn-secondary"
            >
              {bi("Cancel", "বাতিল")}
            </button>
            <button type="submit" disabled={savingPeriod} className="btn btn-primary">
              {savingPeriod
                ? bi("Creating...", "তৈরি হচ্ছে...")
                : bi("Create Period", "পিরিয়ড তৈরি করুন")}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deletingPeriod)}
        onClose={() => setDeletingPeriod(null)}
        onConfirm={handleDeletePeriod}
        loading={deleting}
        title={bi("Delete Billing Period?", "বিলিং পিরিয়ড মুছে ফেলবেন?")}
        message={
          deletingPeriod
            ? bi(
                `Delete "${deletingPeriod.name}"? This only removes the period preset; no financial transactions will be deleted.`,
                `"${deletingPeriod.name}" মুছে ফেলবেন? এতে শুধু পিরিয়ডের নামটি মুছবে; কোনো আর্থিক লেনদেন মুছবে না।`
              )
            : ""
        }
      />
    </div>
  );
}
