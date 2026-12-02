"use client";

import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useLang } from "./LanguageProvider";

export interface FeedbackMessage {
  type: "success" | "error" | "info";
  text: string;
}

export function ToastBanner({
  feedback,
  onDismiss,
}: {
  feedback: FeedbackMessage | null;
  onDismiss: () => void;
}) {
  const { bi } = useLang();
  if (!feedback) return null;

  const isError = feedback.type === "error";
  const isSuccess = feedback.type === "success";

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      className="flex items-start justify-between gap-3 px-4 py-3 rounded-xl border text-sm font-medium"
      style={{
        backgroundColor: isError
          ? "var(--danger-bg)"
          : isSuccess
            ? "var(--accent-soft)"
            : "var(--info-bg)",
        color: isError
          ? "var(--danger)"
          : isSuccess
            ? "var(--accent-text)"
            : "var(--info)",
        borderColor: isError
          ? "var(--danger-border)"
          : isSuccess
            ? "var(--accent)"
            : "var(--info-border)",
      }}
    >
      <div className="flex items-start gap-2.5">
        {isError ? (
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        ) : isSuccess ? (
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        ) : (
          <Info className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        )}
        <span>{feedback.text}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="p-1 rounded-lg hover:opacity-80 shrink-0"
        aria-label={bi("Dismiss notification", "বার্তা বন্ধ করুন")}
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}
