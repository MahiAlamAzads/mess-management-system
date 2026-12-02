"use client";

import { AlertTriangle } from "lucide-react";
import { useLang } from "./LanguageProvider";
import { ModalDialog } from "./ModalDialog";

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  variant?: "danger" | "primary";
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  cancelLabel,
  loading = false,
  variant = "danger",
}: ConfirmDialogProps) {
  const { bi } = useLang();
  const resolvedConfirm = confirmLabel ?? bi("Confirm Delete", "মুছে ফেলুন");
  const resolvedCancel = cancelLabel ?? bi("Cancel", "বাতিল");

  return (
    <ModalDialog open={open} onClose={onClose} title={title}>
      <div className="space-y-5">
        <div className="flex items-start gap-3">
          <div
            className="p-2.5 rounded-xl shrink-0"
            style={{
              backgroundColor:
                variant === "danger" ? "var(--danger-bg)" : "var(--warning-bg)",
              color: variant === "danger" ? "var(--danger)" : "var(--warning)",
            }}
          >
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {message}
          </p>
        </div>

        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            autoFocus
            disabled={loading}
            className="btn btn-secondary"
          >
            {resolvedCancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`btn ${variant === "danger" ? "btn-danger" : "btn-primary"}`}
          >
            {loading ? bi("Processing...", "প্রসেস হচ্ছে...") : resolvedConfirm}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
