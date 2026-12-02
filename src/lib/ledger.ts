import { prisma } from "./prisma";
import {
  EXPENSE_CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  formatDateISO,
  fromPaisa,
  getCurrentMonthISO,
  getMonthRange,
  getTodayISO,
  parseDateOnly,
  toNumber,
  toPaisa,
} from "./money";

export interface ResolvedScope {
  mode: "all" | "period" | "month" | "custom";
  label: string;
  startDate?: Date;
  endDate?: Date;
  startISO?: string;
  endISO?: string;
  periodId?: string;
  month?: string;
}

export interface MemberFinancialSummary {
  id: string;
  fullName: string;
  phone: string | null;
  joiningDate: string;
  status: "ACTIVE" | "INACTIVE";
  sortOrder: number;
  initialBalance: number;
  previousMonthCarry: number;
  openingBalance: number;
  grossDeposited: number;
  totalRefunded: number;
  totalDeposited: number;
  totalDailySpent: number;
  unpaidFinesInScope: number;
  totalExpense: number;
  totalFines: number;
  totalFinesPaid: number;
  outstandingFines: number;
  otherPaidByMember: number;
  periodNet: number;
  availableBalance: number;
}

export type UnifiedTransactionType =
  | "DAILY_EXPENSE"
  | "DEPOSIT"
  | "DEPOSIT_REFUND"
  | "FINE"
  | "FINE_PAYMENT"
  | "SHARED_EXPENSE"
  | "OTHER_INCOME";

export interface UnifiedTransaction {
  id: string;
  sourceId: string;
  type: UnifiedTransactionType;
  typeLabel: string;
  memberId: string | null;
  memberName: string;
  amount: number;
  direction: "IN" | "OUT" | "NEUTRAL";
  date: string;
  description: string;
  categoryOrMethod: string;
  createdAt: string;
}

export async function resolveScope(params: {
  periodId?: string | null;
  month?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  scope?: string | null;
}): Promise<ResolvedScope> {
  if (params.scope === "all") {
    return { mode: "all", label: "All Time" };
  }

  if (params.periodId && params.periodId !== "all") {
    const period = await prisma.messPeriod.findUnique({
      where: { id: params.periodId },
    });
    if (period) {
      return {
        mode: "period",
        label: period.name,
        startDate: period.startDate,
        endDate: period.endDate,
        startISO: formatDateISO(period.startDate),
        endISO: formatDateISO(period.endDate),
        periodId: period.id,
      };
    }
  }

  if (params.month && /^\d{4}-\d{2}$/.test(params.month)) {
    const range = getMonthRange(params.month);
    return {
      mode: "month",
      label: range.label,
      startDate: range.start,
      endDate: range.end,
      startISO: range.startISO,
      endISO: range.endISO,
      month: params.month,
    };
  }

  if (params.startDate && params.endDate) {
    const start = parseDateOnly(params.startDate);
    const end = parseDateOnly(params.endDate);
    return {
      mode: "custom",
      label: `${params.startDate} to ${params.endDate}`,
      startDate: start,
      endDate: end,
      startISO: params.startDate,
      endISO: params.endDate,
    };
  }

  // Default: active mess period if one exists, otherwise All Time
  const activePeriod = await prisma.messPeriod.findFirst({
    where: { isActive: true },
    orderBy: { startDate: "desc" },
  });

  if (activePeriod && params.scope !== "all") {
    return {
      mode: "period",
      label: activePeriod.name,
      startDate: activePeriod.startDate,
      endDate: activePeriod.endDate,
      startISO: formatDateISO(activePeriod.startDate),
      endISO: formatDateISO(activePeriod.endDate),
      periodId: activePeriod.id,
    };
  }

  return { mode: "all", label: "All Time" };
}

export async function getMemberFinancialSummaries(
  scope?: ResolvedScope
): Promise<MemberFinancialSummary[]> {
  const [members, dailyExpenses, deposits, fines, finePayments, otherTransactions] =
    await Promise.all([
      prisma.member.findMany({
        orderBy: [{ sortOrder: "asc" }, { fullName: "asc" }],
      }),
      prisma.dailyExpense.findMany({
        select: { memberId: true, amount: true, date: true },
      }),
      prisma.deposit.findMany({
        select: { memberId: true, type: true, amount: true, date: true },
      }),
      prisma.fine.findMany({
        select: {
          id: true,
          memberId: true,
          amount: true,
          date: true,
          payments: { select: { amount: true, date: true } },
        },
      }),
      prisma.finePayment.findMany({
        select: { memberId: true, amount: true, date: true },
      }),
      prisma.otherTransaction.findMany({
        where: { paidByMemberId: { not: null }, type: "EXPENSE" },
        select: { paidByMemberId: true, amount: true, date: true },
      }),
    ]);

  const startISO = scope?.startISO;
  const endISO = scope?.endISO;
  const isBounded = Boolean(startISO && endISO);

  const inRange = (d: Date) => {
    if (!isBounded) return true;
    const iso = formatDateISO(d);
    return iso >= startISO! && iso <= endISO!;
  };

  const beforeRange = (d: Date) => {
    if (!isBounded) return false;
    return formatDateISO(d) < startISO!;
  };

  const upToEnd = (d: Date) => {
    if (!isBounded) return true;
    return formatDateISO(d) <= endISO!;
  };

  const map = new Map<
    string,
    {
      beforeDeposits: number;
      beforeRefunds: number;
      beforeDaily: number;
      beforeFines: number;
      beforeFinePayments: number;
      deposits: number;
      refunds: number;
      daily: number;
      fines: number;
      finePayments: number;
      unpaidFinesInScope: number;
      otherPaid: number;
      allFinesUpToEnd: number;
      allFinePaymentsUpToEnd: number;
    }
  >();

  for (const m of members) {
    map.set(m.id, {
      beforeDeposits: 0,
      beforeRefunds: 0,
      beforeDaily: 0,
      beforeFines: 0,
      beforeFinePayments: 0,
      deposits: 0,
      refunds: 0,
      daily: 0,
      fines: 0,
      finePayments: 0,
      unpaidFinesInScope: 0,
      otherPaid: 0,
      allFinesUpToEnd: 0,
      allFinePaymentsUpToEnd: 0,
    });
  }

  for (const row of deposits) {
    const acc = map.get(row.memberId);
    if (!acc) continue;
    const p = toPaisa(row.amount);
    if (row.type === "REFUND") {
      if (beforeRange(row.date)) acc.beforeRefunds += p;
      if (inRange(row.date)) acc.refunds += p;
    } else {
      if (beforeRange(row.date)) acc.beforeDeposits += p;
      if (inRange(row.date)) acc.deposits += p;
    }
  }

  for (const row of dailyExpenses) {
    const acc = map.get(row.memberId);
    if (!acc) continue;
    const p = toPaisa(row.amount);
    if (beforeRange(row.date)) acc.beforeDaily += p;
    if (inRange(row.date)) acc.daily += p;
  }

  for (const row of fines) {
    const acc = map.get(row.memberId);
    if (!acc) continue;
    const p = toPaisa(row.amount);
    if (beforeRange(row.date)) acc.beforeFines += p;
    if (inRange(row.date)) {
      acc.fines += p;
      // Unpaid portion of this fine (if not paid by end of scope / all-time)
      const paidForFinePaisa = row.payments
        .filter((pay) => upToEnd(pay.date))
        .reduce((s, pay) => s + toPaisa(pay.amount), 0);
      acc.unpaidFinesInScope += Math.max(0, p - paidForFinePaisa);
    }
    if (upToEnd(row.date)) acc.allFinesUpToEnd += p;
  }

  for (const row of finePayments) {
    const acc = map.get(row.memberId);
    if (!acc) continue;
    const p = toPaisa(row.amount);
    if (beforeRange(row.date)) acc.beforeFinePayments += p;
    if (inRange(row.date)) acc.finePayments += p;
    if (upToEnd(row.date)) acc.allFinePaymentsUpToEnd += p;
  }

  for (const row of otherTransactions) {
    if (!row.paidByMemberId) continue;
    const acc = map.get(row.paidByMemberId);
    if (!acc) continue;
    if (inRange(row.date)) {
      acc.otherPaid += toPaisa(row.amount);
    }
  }

  return members.map((m) => {
    const acc = map.get(m.id)!;
    const initPaisa = toPaisa(m.initialBalance);
    const carryPaisa = toPaisa(m.previousMonthCarry);
    const openingPaisa =
      initPaisa +
      carryPaisa +
      acc.beforeDeposits -
      acc.beforeRefunds -
      acc.beforeDaily -
      (acc.beforeFines - acc.beforeFinePayments);

    const netDepositsPaisa = acc.deposits - acc.refunds;
    const periodNetPaisa =
      netDepositsPaisa - acc.daily - (acc.fines - acc.finePayments);
    const availablePaisa = openingPaisa + periodNetPaisa;
    const outstandingFinesPaisa = Math.max(
      0,
      acc.allFinesUpToEnd - acc.allFinePaymentsUpToEnd
    );

    return {
      id: m.id,
      fullName: m.fullName,
      phone: m.phone,
      joiningDate: formatDateISO(m.joiningDate),
      status: m.status,
      sortOrder: m.sortOrder,
      initialBalance: fromPaisa(initPaisa),
      previousMonthCarry: fromPaisa(carryPaisa),
      openingBalance: fromPaisa(openingPaisa),
      grossDeposited: fromPaisa(acc.deposits),
      totalRefunded: fromPaisa(acc.refunds),
      totalDeposited: fromPaisa(netDepositsPaisa),
      totalDailySpent: fromPaisa(acc.daily),
      unpaidFinesInScope: fromPaisa(acc.unpaidFinesInScope),
      totalExpense: fromPaisa(acc.daily + acc.unpaidFinesInScope),
      totalFines: fromPaisa(acc.fines),
      totalFinesPaid: fromPaisa(acc.finePayments),
      outstandingFines: fromPaisa(outstandingFinesPaisa),
      otherPaidByMember: fromPaisa(acc.otherPaid),
      periodNet: fromPaisa(periodNetPaisa),
      availableBalance: fromPaisa(availablePaisa),
    };
  });
}

export async function getDashboardData(scope: ResolvedScope) {
  const todayISO = getTodayISO();
  const todayDate = parseDateOnly(todayISO);
  const currentMonthRange = getMonthRange(getCurrentMonthISO());

  const dateWhere =
    scope.startDate && scope.endDate
      ? { gte: scope.startDate, lte: scope.endDate }
      : undefined;

  const [
    memberSummaries,
    periods,
    scopedDailyExpenses,
    scopedOtherTransactions,
    scopedFines,
    scopedFinePayments,
    todayDailyExpenses,
    todayOtherExpenses,
    todayFines,
    currentMonthDailyExpenses,
    currentMonthOtherExpenses,
    currentMonthFines,
    allInitialBalances,
    allDepositsInSum,
    allRefundsOutSum,
    allFinePaymentsSum,
    allOtherIncomeSum,
    allDailyExpensesSum,
    allOtherExpensesSum,
  ] = await Promise.all([
    getMemberFinancialSummaries(scope),
    prisma.messPeriod.findMany({ orderBy: { startDate: "desc" } }),
    prisma.dailyExpense.findMany({
      where: dateWhere ? { date: dateWhere } : undefined,
      include: { member: { select: { id: true, fullName: true } } },
      orderBy: { date: "asc" },
    }),
    prisma.otherTransaction.findMany({
      where: dateWhere ? { date: dateWhere } : undefined,
      include: { paidByMember: { select: { id: true, fullName: true } } },
      orderBy: { date: "desc" },
    }),
    prisma.fine.findMany({
      where: dateWhere ? { date: dateWhere } : undefined,
      select: {
        amount: true,
        status: true,
        date: true,
        payments: { select: { amount: true, date: true } },
      },
    }),
    prisma.finePayment.findMany({
      where: dateWhere ? { date: dateWhere } : undefined,
      select: { amount: true },
    }),
    prisma.dailyExpense.aggregate({
      where: { date: todayDate },
      _sum: { amount: true },
    }),
    prisma.otherTransaction.aggregate({
      where: { date: todayDate, type: "EXPENSE" },
      _sum: { amount: true },
    }),
    prisma.fine.findMany({
      where: { date: todayDate },
      select: { amount: true, payments: { select: { amount: true } } },
    }),
    prisma.dailyExpense.aggregate({
      where: { date: { gte: currentMonthRange.start, lte: currentMonthRange.end } },
      _sum: { amount: true },
    }),
    prisma.otherTransaction.aggregate({
      where: {
        date: { gte: currentMonthRange.start, lte: currentMonthRange.end },
        type: "EXPENSE",
      },
      _sum: { amount: true },
    }),
    prisma.fine.findMany({
      where: { date: { gte: currentMonthRange.start, lte: currentMonthRange.end } },
      select: { amount: true, payments: { select: { amount: true, date: true } } },
    }),
    prisma.member.aggregate({
      _sum: { initialBalance: true, previousMonthCarry: true },
    }),
    prisma.deposit.aggregate({
      where: {
        type: "DEPOSIT",
        ...(scope.endDate ? { date: { lte: scope.endDate } } : {}),
      },
      _sum: { amount: true },
    }),
    prisma.deposit.aggregate({
      where: {
        type: "REFUND",
        ...(scope.endDate ? { date: { lte: scope.endDate } } : {}),
      },
      _sum: { amount: true },
    }),
    prisma.finePayment.aggregate({
      where: scope.endDate ? { date: { lte: scope.endDate } } : undefined,
      _sum: { amount: true },
    }),
    prisma.otherTransaction.aggregate({
      where: {
        type: "INCOME",
        ...(scope.endDate ? { date: { lte: scope.endDate } } : {}),
      },
      _sum: { amount: true },
    }),
    prisma.dailyExpense.aggregate({
      where: scope.endDate ? { date: { lte: scope.endDate } } : undefined,
      _sum: { amount: true },
    }),
    prisma.otherTransaction.aggregate({
      where: {
        type: "EXPENSE",
        ...(scope.endDate ? { date: { lte: scope.endDate } } : {}),
      },
      _sum: { amount: true },
    }),
  ]);

  const totalMembers = memberSummaries.length;
  const activeMembers = memberSummaries.filter((m) => m.status === "ACTIVE").length;

  const totalDepositedPaisa = memberSummaries.reduce(
    (s, m) => s + toPaisa(m.totalDeposited),
    0
  );
  const totalRefundedPaisa = memberSummaries.reduce(
    (s, m) => s + toPaisa(m.totalRefunded),
    0
  );
  const totalDailyExpensesPaisa = scopedDailyExpenses.reduce(
    (s, e) => s + toPaisa(e.amount),
    0
  );
  const totalSharedExpensesPaisa = scopedOtherTransactions
    .filter((t) => t.type === "EXPENSE")
    .reduce((s, t) => s + toPaisa(t.amount), 0);
  const totalOtherIncomePaisa = scopedOtherTransactions
    .filter((t) => t.type === "INCOME")
    .reduce((s, t) => s + toPaisa(t.amount), 0);

  const totalFinesAssignedPaisa = scopedFines.reduce(
    (s, f) => s + toPaisa(f.amount),
    0
  );
  const totalFinesCollectedPaisa = scopedFinePayments.reduce(
    (s, fp) => s + toPaisa(fp.amount),
    0
  );
  const scopeEndISO = scope.endISO;
  const totalUnpaidFinesPaisa = scopedFines.reduce((sum, f) => {
    const finePaisa = toPaisa(f.amount);
    const paidPaisa = f.payments
      .filter((p) => !scopeEndISO || formatDateISO(p.date) <= scopeEndISO)
      .reduce((s, p) => s + toPaisa(p.amount), 0);
    return sum + Math.max(0, finePaisa - paidPaisa);
  }, 0);
  const unpaidFineCount = scopedFines.filter((f) => f.status !== "PAID").length;

  // Unpaid fines are added to Total Expenses until paid
  const totalExpensesPaisa =
    totalDailyExpensesPaisa + totalSharedExpensesPaisa + totalUnpaidFinesPaisa;

  // Cumulative Mess Fund Remaining (Actual Cash in Hand) up to scope endDate
  const totalPreviousMonthCarryPaisa = toPaisa(
    allInitialBalances._sum.previousMonthCarry
  );
  const messFundRemainingPaisa =
    toPaisa(allInitialBalances._sum.initialBalance) +
    totalPreviousMonthCarryPaisa +
    toPaisa(allDepositsInSum._sum.amount) -
    toPaisa(allRefundsOutSum._sum.amount) +
    toPaisa(allFinePaymentsSum._sum.amount) +
    toPaisa(allOtherIncomeSum._sum.amount) -
    toPaisa(allDailyExpensesSum._sum.amount) -
    toPaisa(allOtherExpensesSum._sum.amount);

  const todayUnpaidFinesPaisa = todayFines.reduce((sum, f) => {
    const paid = f.payments.reduce((s, p) => s + toPaisa(p.amount), 0);
    return sum + Math.max(0, toPaisa(f.amount) - paid);
  }, 0);
  const todayExpensesPaisa =
    toPaisa(todayDailyExpenses._sum.amount) +
    toPaisa(todayOtherExpenses._sum.amount) +
    todayUnpaidFinesPaisa;

  const currentMonthUnpaidFinesPaisa = currentMonthFines.reduce((sum, f) => {
    const paid = f.payments
      .filter((p) => formatDateISO(p.date) <= currentMonthRange.endISO)
      .reduce((s, p) => s + toPaisa(p.amount), 0);
    return sum + Math.max(0, toPaisa(f.amount) - paid);
  }, 0);
  const currentMonthExpensesPaisa =
    toPaisa(currentMonthDailyExpenses._sum.amount) +
    toPaisa(currentMonthOtherExpenses._sum.amount) +
    currentMonthUnpaidFinesPaisa;

  // Build Daily Trend Chart (grouped by date)
  const dailyMap = new Map<string, { daily: number; shared: number }>();
  for (const e of scopedDailyExpenses) {
    const key = formatDateISO(e.date);
    const cur = dailyMap.get(key) ?? { daily: 0, shared: 0 };
    cur.daily += toPaisa(e.amount);
    dailyMap.set(key, cur);
  }
  for (const t of scopedOtherTransactions) {
    if (t.type !== "EXPENSE") continue;
    const key = formatDateISO(t.date);
    const cur = dailyMap.get(key) ?? { daily: 0, shared: 0 };
    cur.shared += toPaisa(t.amount);
    dailyMap.set(key, cur);
  }

  const expenseTrend = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({
      date,
      label: date.slice(5),
      dailyExpense: fromPaisa(v.daily),
      sharedExpense: fromPaisa(v.shared),
      total: fromPaisa(v.daily + v.shared),
    }));

  // Member-wise chart data
  const memberChart = memberSummaries.map((m) => ({
    id: m.id,
    name: m.fullName,
    deposited: m.totalDeposited,
    spent: m.totalExpense,
    outstandingFines: m.outstandingFines,
    balance: m.availableBalance,
  }));

  // Shared expenses by category
  const categoryMap = new Map<string, number>();
  for (const t of scopedOtherTransactions) {
    if (t.type !== "EXPENSE") continue;
    const prev = categoryMap.get(t.category) ?? 0;
    categoryMap.set(t.category, prev + toPaisa(t.amount));
  }
  const sharedByCategory = Array.from(categoryMap.entries())
    .map(([category, paisa]) => ({
      category,
      label: EXPENSE_CATEGORY_LABELS[category] ?? category,
      amount: fromPaisa(paisa),
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    scope,
    todayISO,
    currentMonthLabel: currentMonthRange.label,
    kpis: {
      totalMembers,
      activeMembers,
      totalPreviousMonthCarry: fromPaisa(totalPreviousMonthCarryPaisa),
      totalDeposited: fromPaisa(totalDepositedPaisa),
      totalRefunded: fromPaisa(totalRefundedPaisa),
      totalDailyExpenses: fromPaisa(totalDailyExpensesPaisa),
      totalSharedExpenses: fromPaisa(totalSharedExpensesPaisa),
      totalUnpaidFines: fromPaisa(totalUnpaidFinesPaisa),
      totalExpenses: fromPaisa(totalExpensesPaisa),
      totalOtherIncome: fromPaisa(totalOtherIncomePaisa),
      totalFinesAssigned: fromPaisa(totalFinesAssignedPaisa),
      totalFinesCollected: fromPaisa(totalFinesCollectedPaisa),
      unpaidFineCount,
      totalMoneyRemaining: fromPaisa(messFundRemainingPaisa),
      todayExpenses: fromPaisa(todayExpensesPaisa),
      currentMonthExpenses: fromPaisa(currentMonthExpensesPaisa),
    },
    memberSummaries,
    expenseTrend,
    memberChart,
    sharedByCategory,
    periods: periods.map((p) => ({
      id: p.id,
      name: p.name,
      startDate: formatDateISO(p.startDate),
      endDate: formatDateISO(p.endDate),
      isActive: p.isActive,
      notes: p.notes,
    })),
  };
}

export async function getUnifiedTransactions(filters: {
  date?: string | null;
  startDate?: Date;
  endDate?: Date;
  memberId?: string | null;
  type?: string | null;
  search?: string | null;
  limit?: number;
}): Promise<UnifiedTransaction[]> {
  const dateFilter = filters.date
    ? parseDateOnly(filters.date)
    : filters.startDate && filters.endDate
      ? { gte: filters.startDate, lte: filters.endDate }
      : undefined;

  const memberFilter = filters.memberId || undefined;
  const requestedType = filters.type || "ALL";

  const shouldFetch = (t: UnifiedTransactionType) => {
    if (requestedType === "ALL") return true;
    if (requestedType === "EXPENSE") {
      return t === "DAILY_EXPENSE" || t === "SHARED_EXPENSE";
    }
    if (requestedType === "FINE_ALL") {
      return t === "FINE" || t === "FINE_PAYMENT";
    }
    return requestedType === t;
  };

  const [daily, deposits, fines, finePayments, others] = await Promise.all([
    shouldFetch("DAILY_EXPENSE")
      ? prisma.dailyExpense.findMany({
          where: {
            ...(dateFilter ? { date: dateFilter } : {}),
            ...(memberFilter ? { memberId: memberFilter } : {}),
          },
          include: { member: { select: { id: true, fullName: true } } },
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        })
      : [],
    shouldFetch("DEPOSIT") || shouldFetch("DEPOSIT_REFUND")
      ? prisma.deposit.findMany({
          where: {
            ...(dateFilter ? { date: dateFilter } : {}),
            ...(memberFilter ? { memberId: memberFilter } : {}),
            ...(requestedType === "DEPOSIT" ? { type: "DEPOSIT" } : {}),
            ...(requestedType === "DEPOSIT_REFUND" ? { type: "REFUND" } : {}),
          },
          include: { member: { select: { id: true, fullName: true } } },
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        })
      : [],
    shouldFetch("FINE")
      ? prisma.fine.findMany({
          where: {
            ...(dateFilter ? { date: dateFilter } : {}),
            ...(memberFilter ? { memberId: memberFilter } : {}),
          },
          include: { member: { select: { id: true, fullName: true } } },
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        })
      : [],
    shouldFetch("FINE_PAYMENT")
      ? prisma.finePayment.findMany({
          where: {
            ...(dateFilter ? { date: dateFilter } : {}),
            ...(memberFilter ? { memberId: memberFilter } : {}),
          },
          include: {
            member: { select: { id: true, fullName: true } },
            fine: { select: { reason: true } },
          },
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        })
      : [],
    shouldFetch("SHARED_EXPENSE") || shouldFetch("OTHER_INCOME")
      ? prisma.otherTransaction.findMany({
          where: {
            ...(dateFilter ? { date: dateFilter } : {}),
            ...(memberFilter ? { paidByMemberId: memberFilter } : {}),
            ...(requestedType === "SHARED_EXPENSE" ? { type: "EXPENSE" } : {}),
            ...(requestedType === "OTHER_INCOME" ? { type: "INCOME" } : {}),
          },
          include: { paidByMember: { select: { id: true, fullName: true } } },
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        })
      : [],
  ]);

  const items: UnifiedTransaction[] = [];

  for (const e of daily) {
    items.push({
      id: `de_${e.id}`,
      sourceId: e.id,
      type: "DAILY_EXPENSE",
      typeLabel: "Daily Expense",
      memberId: e.memberId,
      memberName: e.member.fullName,
      amount: toNumber(e.amount),
      direction: "OUT",
      date: formatDateISO(e.date),
      description: e.note?.trim() || "Daily meal & mess spending",
      categoryOrMethod: "Daily Expense",
      createdAt: e.createdAt.toISOString(),
    });
  }

  for (const d of deposits) {
    const isRefund = d.type === "REFUND";
    items.push({
      id: `dep_${d.id}`,
      sourceId: d.id,
      type: isRefund ? "DEPOSIT_REFUND" : "DEPOSIT",
      typeLabel: isRefund ? "Refund (টাকা ফেরত)" : "Deposit (টাকা জমা)",
      memberId: d.memberId,
      memberName: d.member.fullName,
      amount: toNumber(d.amount),
      direction: isRefund ? "OUT" : "IN",
      date: formatDateISO(d.date),
      description:
        [d.description?.trim(), d.reference?.trim() ? `Ref: ${d.reference.trim()}` : ""]
          .filter(Boolean)
          .join(" · ") || (isRefund ? "Deposit refund / withdrawal" : "Mess fund deposit"),
      categoryOrMethod: PAYMENT_METHOD_LABELS[d.paymentMethod] ?? d.paymentMethod,
      createdAt: d.createdAt.toISOString(),
    });
  }

  for (const f of fines) {
    items.push({
      id: `fine_${f.id}`,
      sourceId: f.id,
      type: "FINE",
      typeLabel: "Fine Assigned (জরিমানা)",
      memberId: f.memberId,
      memberName: f.member.fullName,
      amount: toNumber(f.amount),
      direction: "OUT",
      date: formatDateISO(f.date),
      description: f.reason,
      categoryOrMethod: f.status,
      createdAt: f.createdAt.toISOString(),
    });
  }

  for (const fp of finePayments) {
    items.push({
      id: `fp_${fp.id}`,
      sourceId: fp.id,
      type: "FINE_PAYMENT",
      typeLabel: "Fine Payment",
      memberId: fp.memberId,
      memberName: fp.member.fullName,
      amount: toNumber(fp.amount),
      direction: "IN",
      date: formatDateISO(fp.date),
      description: fp.note?.trim()
        ? `${fp.fine.reason} (${fp.note.trim()})`
        : `Payment for: ${fp.fine.reason}`,
      categoryOrMethod: PAYMENT_METHOD_LABELS[fp.paymentMethod] ?? fp.paymentMethod,
      createdAt: fp.createdAt.toISOString(),
    });
  }

  for (const o of others) {
    const isIncome = o.type === "INCOME";
    items.push({
      id: `oth_${o.id}`,
      sourceId: o.id,
      type: isIncome ? "OTHER_INCOME" : "SHARED_EXPENSE",
      typeLabel: isIncome ? "Other Income" : "Shared Expense",
      memberId: o.paidByMemberId,
      memberName: o.paidByMember?.fullName ?? "Mess Fund (Shared)",
      amount: toNumber(o.amount),
      direction: isIncome ? "IN" : "OUT",
      date: formatDateISO(o.date),
      description: o.description?.trim()
        ? `${o.title} — ${o.description.trim()}`
        : o.title,
      categoryOrMethod: EXPENSE_CATEGORY_LABELS[o.category] ?? o.category,
      createdAt: o.createdAt.toISOString(),
    });
  }

  let filtered = items;
  if (filters.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    filtered = items.filter(
      (item) =>
        item.memberName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.categoryOrMethod.toLowerCase().includes(q) ||
        item.typeLabel.toLowerCase().includes(q)
    );
  }

  filtered.sort((a, b) => {
    const dateDiff = b.date.localeCompare(a.date);
    if (dateDiff !== 0) return dateDiff;
    return b.createdAt.localeCompare(a.createdAt);
  });

  if (filters.limit && filters.limit > 0) {
    return filtered.slice(0, filters.limit);
  }
  return filtered;
}

export async function recalculateFineStatus(fineId: string) {
  const fine = await prisma.fine.findUnique({
    where: { id: fineId },
    include: { payments: { select: { amount: true } } },
  });
  if (!fine) return null;

  const finePaisa = toPaisa(fine.amount);
  const paidPaisa = fine.payments.reduce((sum, p) => sum + toPaisa(p.amount), 0);

  let status: "UNPAID" | "PARTIAL" | "PAID" = "UNPAID";
  if (paidPaisa >= finePaisa && finePaisa > 0) {
    status = "PAID";
  } else if (paidPaisa > 0) {
    status = "PARTIAL";
  }

  return prisma.fine.update({
    where: { id: fineId },
    data: { status },
  });
}
