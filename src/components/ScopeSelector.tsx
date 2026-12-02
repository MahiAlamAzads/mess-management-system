"use client";

import { Calendar } from "lucide-react";

export interface PeriodOption {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

export interface ScopeFilterValue {
  mode: "period" | "month" | "all";
  periodId: string;
  month: string;
}

interface ScopeSelectorProps {
  value: ScopeFilterValue;
  onChange: (next: ScopeFilterValue) => void;
  periods: PeriodOption[];
  label?: string;
}

export function ScopeSelector({
  value,
  onChange,
  periods,
  label = "Billing Scope",
}: ScopeSelectorProps) {
  return (
    <div
      className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl border"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-default)",
      }}
    >
      <span
        className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide px-1.5"
        style={{ color: "var(--text-secondary)" }}
      >
        <Calendar className="w-4 h-4" aria-hidden="true" />
        {label}
      </span>

      <select
        aria-label="Filter scope type"
        value={value.mode}
        onChange={(e) => {
          const nextMode = e.target.value as ScopeFilterValue["mode"];
          const activePeriod = periods.find((p) => p.isActive) ?? periods[0];
          onChange({
            ...value,
            mode: nextMode,
            periodId:
              nextMode === "period"
                ? value.periodId || activePeriod?.id || ""
                : value.periodId,
          });
        }}
        className="!min-h-[38px] !py-1.5 text-sm"
      >
        {periods.length > 0 && <option value="period">Mess Period</option>}
        <option value="month">Calendar Month</option>
        <option value="all">All Time</option>
      </select>

      {value.mode === "period" && periods.length > 0 && (
        <select
          aria-label="Select mess billing period"
          value={value.periodId}
          onChange={(e) => onChange({ ...value, periodId: e.target.value })}
          className="!min-h-[38px] !py-1.5 text-sm"
        >
          {periods.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.startDate} → {p.endDate})
              {p.isActive ? " · Active" : ""}
            </option>
          ))}
        </select>
      )}

      {value.mode === "month" && (
        <input
          type="month"
          aria-label="Select calendar month"
          value={value.month}
          onChange={(e) => onChange({ ...value, month: e.target.value })}
          className="!min-h-[38px] !py-1.5 text-sm"
        />
      )}
    </div>
  );
}

export function buildScopeQueryParams(filter: ScopeFilterValue): URLSearchParams {
  const params = new URLSearchParams();
  if (filter.mode === "all") {
    params.set("scope", "all");
  } else if (filter.mode === "month" && filter.month) {
    params.set("month", filter.month);
  } else if (filter.mode === "period" && filter.periodId) {
    params.set("periodId", filter.periodId);
  } else {
    params.set("scope", "all");
  }
  return params;
}
