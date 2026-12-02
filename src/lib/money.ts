export type DecimalLike = number | string | { toString(): string } | null | undefined;

export function toNumber(value: DecimalLike): number {
  if (value === null || value === undefined) return 0;
  const num = typeof value === "number" ? value : Number(value.toString());
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100) / 100;
}

export function toPaisa(value: DecimalLike): number {
  return Math.round(toNumber(value) * 100);
}

export function fromPaisa(paisa: number): number {
  return Math.round(paisa) / 100;
}

export function formatTaka(
  value: DecimalLike,
  options?: { showSign?: boolean; decimals?: boolean }
): string {
  const num = toNumber(value);
  const abs = Math.abs(num);
  const hasFraction = Math.round(abs * 100) % 100 !== 0;
  const showDecimals = options?.decimals ?? hasFraction;

  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(abs);

  if (num < 0) return `−৳${formatted}`;
  if (options?.showSign && num > 0) return `+৳${formatted}`;
  return `৳${formatted}`;
}

export function parseDateOnly(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    throw new Error(`Invalid date format: ${dateStr}. Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date: ${dateStr}`);
  }
  return d;
}

export function formatDateISO(date: Date | string): string {
  if (typeof date === "string") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
    const d = new Date(date);
    return d.toISOString().slice(0, 10);
  }
  return date.toISOString().slice(0, 10);
}

export function formatDateDisplay(date: Date | string): string {
  const iso = formatDateISO(date);
  const d = parseDateOnly(iso);
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

export function formatDateTimeDisplay(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka",
  }).format(d);
}

export function getTodayISO(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthISO(): string {
  return getTodayISO().slice(0, 7);
}

export function getMonthRange(monthStr: string): {
  start: Date;
  end: Date;
  startISO: string;
  endISO: string;
  label: string;
} {
  const match = /^(\d{4})-(\d{2})$/.exec(monthStr.trim());
  if (!match) {
    throw new Error(`Invalid month format: ${monthStr}. Expected YYYY-MM.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new Error(`Invalid month: ${monthStr}`);
  }
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  const label = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(start);

  return {
    start,
    end,
    startISO: formatDateISO(start),
    endISO: formatDateISO(end),
    label,
  };
}

export function shiftDateISO(dateStr: string, deltaDays: number): string {
  const d = parseDateOnly(dateStr);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return formatDateISO(d);
}

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: "Cash",
  BKASH: "bKash",
  NAGAD: "Nagad",
  ROCKET: "Rocket",
  BANK: "Bank Transfer",
  OTHER: "Other",
};

export const PAYMENT_METHOD_LABELS_BN: Record<string, string> = {
  CASH: "ক্যাশ",
  BKASH: "বিকাশ",
  NAGAD: "নগদ",
  ROCKET: "রকেট",
  BANK: "ব্যাংক ট্রান্সফার",
  OTHER: "অন্যান্য",
};

export function getPaymentMethodLabel(
  method: string,
  lang: "en" | "bn" = "en"
): string {
  if (lang === "bn") {
    return PAYMENT_METHOD_LABELS_BN[method] ?? PAYMENT_METHOD_LABELS[method] ?? method;
  }
  return PAYMENT_METHOD_LABELS[method] ?? method;
}

export const EXPENSE_CATEGORY_LABELS: Record<string, string> = {
  GROCERY: "Grocery Shopping",
  ELECTRICITY: "Electricity Bill",
  GAS: "Gas Bill",
  INTERNET: "Internet Bill",
  WATER: "Water Bill",
  CLEANING: "Cleaning Expenses",
  MAINTENANCE: "Maintenance",
  RENT: "House / Mess Rent",
  OTHER_INCOME: "Other Income",
  MISCELLANEOUS: "Miscellaneous",
};

export const EXPENSE_CATEGORY_LABELS_BN: Record<string, string> = {
  GROCERY: "বাজার খরচ",
  ELECTRICITY: "বিদ্যুৎ বিল",
  GAS: "গ্যাস বিল",
  INTERNET: "ইন্টারনেট বিল",
  WATER: "পানি বিল",
  CLEANING: "পরিচ্ছন্নতা খরচ",
  MAINTENANCE: "রক্ষণাবেক্ষণ",
  RENT: "বাসা / মেস ভাড়া",
  OTHER_INCOME: "অন্যান্য আয়",
  MISCELLANEOUS: "বিবিধ",
};

export function getExpenseCategoryLabel(
  category: string,
  lang: "en" | "bn" = "en"
): string {
  if (lang === "bn") {
    return (
      EXPENSE_CATEGORY_LABELS_BN[category] ??
      EXPENSE_CATEGORY_LABELS[category] ??
      category
    );
  }
  return EXPENSE_CATEGORY_LABELS[category] ?? category;
}

export const TRANSACTION_TYPE_LABELS_BN: Record<string, string> = {
  DEPOSIT: "টাকা জমা",
  DEPOSIT_REFUND: "টাকা ফেরত",
  DAILY_EXPENSE: "দৈনিক খরচ",
  FINE: "জরিমানা",
  FINE_PAYMENT: "জরিমানা পরিশোধ",
  SHARED_EXPENSE: "শেয়ার্ড খরচ",
  OTHER_INCOME: "অন্যান্য আয়",
};

export function getTransactionTypeLabel(
  type: string,
  fallbackEn: string,
  lang: "en" | "bn" = "en"
): string {
  if (lang === "bn") {
    return TRANSACTION_TYPE_LABELS_BN[type] ?? fallbackEn;
  }
  return fallbackEn;
}
