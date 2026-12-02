"use client";

import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  PauseCircle,
  Scale,
  Wallet,
} from "lucide-react";

type BadgeVariant =
  | "active"
  | "inactive"
  | "paid"
  | "partial"
  | "unpaid"
  | "surplus"
  | "due"
  | "neutral"
  | "in"
  | "out";

export function StatusBadge({
  variant,
  label,
}: {
  variant: BadgeVariant;
  label: string;
}) {
  const styles: Record<
    BadgeVariant,
    { bg: string; color: string; border: string; icon: React.ReactNode }
  > = {
    active: {
      bg: "var(--accent-soft)",
      color: "var(--accent-text)",
      border: "transparent",
      icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    paid: {
      bg: "var(--accent-soft)",
      color: "var(--accent-text)",
      border: "transparent",
      icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    surplus: {
      bg: "var(--accent-soft)",
      color: "var(--accent-text)",
      border: "transparent",
      icon: <Wallet className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    in: {
      bg: "var(--accent-soft)",
      color: "var(--accent-text)",
      border: "transparent",
      icon: <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    partial: {
      bg: "var(--warning-bg)",
      color: "var(--warning)",
      border: "var(--warning-border)",
      icon: <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    unpaid: {
      bg: "var(--danger-bg)",
      color: "var(--danger)",
      border: "var(--danger-border)",
      icon: <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    due: {
      bg: "var(--danger-bg)",
      color: "var(--danger)",
      border: "var(--danger-border)",
      icon: <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    out: {
      bg: "var(--danger-bg)",
      color: "var(--danger)",
      border: "var(--danger-border)",
      icon: <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    inactive: {
      bg: "var(--bg-subtle)",
      color: "var(--text-secondary)",
      border: "var(--border-default)",
      icon: <PauseCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    neutral: {
      bg: "var(--info-bg)",
      color: "var(--info)",
      border: "var(--info-border)",
      icon: <Scale className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
  };

  const s = styles[variant];
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap"
      style={{
        backgroundColor: s.bg,
        color: s.color,
        border: `1px solid ${s.border}`,
      }}
    >
      {s.icon}
      <span>{label}</span>
    </span>
  );
}
