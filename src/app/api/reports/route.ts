import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { getDashboardData, resolveScope } from "@/lib/ledger";
import {
  EXPENSE_CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  formatDateISO,
  fromPaisa,
  getCurrentMonthISO,
  toNumber,
  toPaisa,
} from "@/lib/money";
import { handleApiError } from "@/lib/api-helpers";

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const sp = request.nextUrl.searchParams;
    const hasFilter =
      sp.get("periodId") || sp.get("month") || sp.get("startDate") || sp.get("scope");

    const scope = await resolveScope({
      periodId: sp.get("periodId"),
      month: hasFilter ? sp.get("month") : getCurrentMonthISO(),
      startDate: sp.get("startDate"),
      endDate: sp.get("endDate"),
      scope: sp.get("scope"),
    });

    const dateWhere =
      scope.startDate && scope.endDate
        ? { gte: scope.startDate, lte: scope.endDate }
        : undefined;

    const [dashboard, dailyExpenses, deposits, fines, sharedTransactions] =
      await Promise.all([
        getDashboardData(scope),
        prisma.dailyExpense.findMany({
          where: dateWhere ? { date: dateWhere } : undefined,
          include: { member: { select: { fullName: true } } },
          orderBy: [{ date: "asc" }, { createdAt: "asc" }],
        }),
        prisma.deposit.findMany({
          where: dateWhere ? { date: dateWhere } : undefined,
          include: { member: { select: { fullName: true } } },
          orderBy: [{ date: "asc" }, { createdAt: "asc" }],
        }),
        prisma.fine.findMany({
          where: dateWhere ? { date: dateWhere } : undefined,
          include: {
            member: { select: { fullName: true } },
            payments: true,
          },
          orderBy: [{ date: "asc" }, { createdAt: "asc" }],
        }),
        prisma.otherTransaction.findMany({
          where: dateWhere ? { date: dateWhere } : undefined,
          include: { paidByMember: { select: { fullName: true } } },
          orderBy: [{ date: "asc" }, { createdAt: "asc" }],
        }),
      ]);

    return NextResponse.json({
      scope,
      summary: dashboard.kpis,
      memberBreakdown: dashboard.memberSummaries,
      sharedByCategory: dashboard.sharedByCategory,
      expenseTrend: dashboard.expenseTrend,
      periods: dashboard.periods,
      details: {
        dailyExpenses: dailyExpenses.map((e) => ({
          id: e.id,
          date: formatDateISO(e.date),
          memberName: e.member.fullName,
          amount: toNumber(e.amount),
          note: e.note ?? "",
        })),
        deposits: deposits.map((d) => ({
          id: d.id,
          date: formatDateISO(d.date),
          memberName: d.member.fullName,
          type: d.type,
          amount: d.type === "REFUND" ? -toNumber(d.amount) : toNumber(d.amount),
          paymentMethod: PAYMENT_METHOD_LABELS[d.paymentMethod] ?? d.paymentMethod,
          reference: d.reference ?? "",
          description: d.description ?? "",
        })),
        fines: fines.map((f) => {
          const paidPaisa = f.payments.reduce((s, p) => s + toPaisa(p.amount), 0);
          const amountPaisa = toPaisa(f.amount);
          return {
            id: f.id,
            date: formatDateISO(f.date),
            memberName: f.member.fullName,
            reason: f.reason,
            amount: toNumber(f.amount),
            paidAmount: fromPaisa(paidPaisa),
            remainingAmount: fromPaisa(Math.max(0, amountPaisa - paidPaisa)),
            status: f.status,
          };
        }),
        otherTransactions: sharedTransactions.map((t) => ({
          id: t.id,
          date: formatDateISO(t.date),
          type: t.type,
          title: t.title,
          category: EXPENSE_CATEGORY_LABELS[t.category] ?? t.category,
          amount: toNumber(t.amount),
          paidBy: t.paidByMember?.fullName ?? "Mess Fund",
          description: t.description ?? "",
        })),
      },
    });
  } catch (error) {
    return handleApiError(error, "Failed to generate report.");
  }
}
