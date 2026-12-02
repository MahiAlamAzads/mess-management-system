import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import {
  getMemberFinancialSummaries,
  getUnifiedTransactions,
  resolveScope,
} from "@/lib/ledger";
import { memberUpdateSchema } from "@/lib/validation";
import {
  formatDateISO,
  fromPaisa,
  parseDateOnly,
  toNumber,
  toPaisa,
} from "@/lib/money";
import { handleApiError } from "@/lib/api-helpers";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const sp = request.nextUrl.searchParams;
    const scope = await resolveScope({
      periodId: sp.get("periodId"),
      month: sp.get("month"),
      startDate: sp.get("startDate"),
      endDate: sp.get("endDate"),
      scope: sp.get("scope") ?? "all",
    });

    const [summaries, transactions, fines, periods] = await Promise.all([
      getMemberFinancialSummaries(scope),
      getUnifiedTransactions({
        memberId: id,
        startDate: scope.startDate,
        endDate: scope.endDate,
      }),
      prisma.fine.findMany({
        where: {
          memberId: id,
          ...(scope.startDate && scope.endDate
            ? { date: { gte: scope.startDate, lte: scope.endDate } }
            : {}),
        },
        include: { payments: { orderBy: { date: "desc" } } },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      }),
      prisma.messPeriod.findMany({ orderBy: { startDate: "desc" } }),
    ]);

    const member = summaries.find((m) => m.id === id);
    if (!member) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    // Compute running balance chronologically for member ledger transactions
    const ledgerTransactions = transactions.filter(
      (t) =>
        t.type === "DEPOSIT" ||
        t.type === "DEPOSIT_REFUND" ||
        t.type === "DAILY_EXPENSE" ||
        t.type === "FINE" ||
        t.type === "FINE_PAYMENT"
    );

    const chronological = [...ledgerTransactions].reverse();
    let runningPaisa = toPaisa(member.openingBalance);
    const runningMap = new Map<string, number>();

    for (const tx of chronological) {
      const p = toPaisa(tx.amount);
      if (tx.type === "DEPOSIT" || tx.type === "FINE_PAYMENT") {
        runningPaisa += p;
      } else if (
        tx.type === "DAILY_EXPENSE" ||
        tx.type === "FINE" ||
        tx.type === "DEPOSIT_REFUND"
      ) {
        runningPaisa -= p;
      }
      runningMap.set(tx.id, fromPaisa(runningPaisa));
    }

    const enrichedTransactions = transactions.map((tx) => ({
      ...tx,
      runningBalance: runningMap.has(tx.id) ? runningMap.get(tx.id)! : null,
    }));

    return NextResponse.json({
      member,
      scope,
      transactions: enrichedTransactions,
      fines: fines.map((f) => {
        const paidPaisa = f.payments.reduce((s, p) => s + toPaisa(p.amount), 0);
        const amountPaisa = toPaisa(f.amount);
        return {
          id: f.id,
          amount: toNumber(f.amount),
          paidAmount: fromPaisa(paidPaisa),
          remainingAmount: fromPaisa(Math.max(0, amountPaisa - paidPaisa)),
          reason: f.reason,
          date: formatDateISO(f.date),
          status: f.status,
          payments: f.payments.map((p) => ({
            id: p.id,
            amount: toNumber(p.amount),
            date: formatDateISO(p.date),
            paymentMethod: p.paymentMethod,
            note: p.note,
          })),
        };
      }),
      periods: periods.map((p) => ({
        id: p.id,
        name: p.name,
        startDate: formatDateISO(p.startDate),
        endDate: formatDateISO(p.endDate),
        isActive: p.isActive,
      })),
    });
  } catch (error) {
    return handleApiError(error, "Failed to load member profile.");
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const data = memberUpdateSchema.parse(body);

    const updated = await prisma.member.update({
      where: { id },
      data: {
        ...(data.fullName !== undefined ? { fullName: data.fullName } : {}),
        ...(data.phone !== undefined ? { phone: data.phone || null } : {}),
        ...(data.joiningDate !== undefined
          ? { joiningDate: parseDateOnly(data.joiningDate) }
          : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.initialBalance !== undefined
          ? { initialBalance: data.initialBalance }
          : {}),
        ...(data.previousMonthCarry !== undefined
          ? { previousMonthCarry: data.previousMonthCarry }
          : {}),
      },
    });

    return NextResponse.json({
      member: {
        id: updated.id,
        fullName: updated.fullName,
        phone: updated.phone,
        joiningDate: formatDateISO(updated.joiningDate),
        status: updated.status,
        initialBalance: toNumber(updated.initialBalance),
        previousMonthCarry: toNumber(updated.previousMonthCarry),
      },
    });
  } catch (error) {
    return handleApiError(error, "Failed to update member.");
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const [expenseCount, depositCount, fineCount, paymentCount] = await Promise.all([
      prisma.dailyExpense.count({ where: { memberId: id } }),
      prisma.deposit.count({ where: { memberId: id } }),
      prisma.fine.count({ where: { memberId: id } }),
      prisma.finePayment.count({ where: { memberId: id } }),
    ]);

    const totalLinked = expenseCount + depositCount + fineCount + paymentCount;
    if (totalLinked > 0) {
      return NextResponse.json(
        {
          error:
            "This member has existing financial history. Deactivate the member instead of deleting to preserve accurate mess ledgers.",
        },
        { status: 409 }
      );
    }

    await prisma.member.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error, "Failed to delete member.");
  }
}
