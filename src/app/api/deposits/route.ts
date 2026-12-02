import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { getMemberFinancialSummaries, resolveScope } from "@/lib/ledger";
import { depositCreateSchema } from "@/lib/validation";
import { formatDateISO, fromPaisa, parseDateOnly, toNumber, toPaisa } from "@/lib/money";
import { handleApiError } from "@/lib/api-helpers";
import { DepositType, PaymentMethod } from "@prisma/client";

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const sp = request.nextUrl.searchParams;
    const scope = await resolveScope({
      periodId: sp.get("periodId"),
      month: sp.get("month"),
      startDate: sp.get("startDate"),
      endDate: sp.get("endDate"),
      scope: sp.get("scope") ?? "all",
    });

    const memberId = sp.get("memberId") || undefined;
    const paymentMethod = sp.get("paymentMethod") as PaymentMethod | null;
    const typeFilter = sp.get("type") as DepositType | null;

    const [deposits, memberSummaries, periods] = await Promise.all([
      prisma.deposit.findMany({
        where: {
          ...(scope.startDate && scope.endDate
            ? { date: { gte: scope.startDate, lte: scope.endDate } }
            : {}),
          ...(memberId ? { memberId } : {}),
          ...(paymentMethod ? { paymentMethod } : {}),
          ...(typeFilter ? { type: typeFilter } : {}),
        },
        include: { member: { select: { id: true, fullName: true, status: true } } },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      }),
      getMemberFinancialSummaries(),
      prisma.messPeriod.findMany({ orderBy: { startDate: "desc" } }),
    ]);

    let grossDepositsPaisa = 0;
    let totalRefundsPaisa = 0;
    const byMemberMap = new Map<
      string,
      {
        memberId: string;
        memberName: string;
        grossPaisa: number;
        refundPaisa: number;
        count: number;
      }
    >();

    for (const d of deposits) {
      const p = toPaisa(d.amount);
      const isRefund = d.type === "REFUND";
      if (isRefund) totalRefundsPaisa += p;
      else grossDepositsPaisa += p;

      const cur = byMemberMap.get(d.memberId) ?? {
        memberId: d.memberId,
        memberName: d.member.fullName,
        grossPaisa: 0,
        refundPaisa: 0,
        count: 0,
      };
      if (isRefund) cur.refundPaisa += p;
      else cur.grossPaisa += p;
      cur.count += 1;
      byMemberMap.set(d.memberId, cur);
    }

    return NextResponse.json({
      scope,
      totalGrossDeposits: fromPaisa(grossDepositsPaisa),
      totalRefunds: fromPaisa(totalRefundsPaisa),
      totalDeposits: fromPaisa(grossDepositsPaisa - totalRefundsPaisa),
      deposits: deposits.map((d) => ({
        id: d.id,
        memberId: d.memberId,
        memberName: d.member.fullName,
        type: d.type,
        amount: toNumber(d.amount),
        date: formatDateISO(d.date),
        paymentMethod: d.paymentMethod,
        reference: d.reference,
        description: d.description,
        createdAt: d.createdAt.toISOString(),
      })),
      memberTotals: Array.from(byMemberMap.values())
        .map((m) => ({
          memberId: m.memberId,
          memberName: m.memberName,
          gross: fromPaisa(m.grossPaisa),
          refunded: fromPaisa(m.refundPaisa),
          total: fromPaisa(m.grossPaisa - m.refundPaisa),
          count: m.count,
        }))
        .sort((a, b) => b.total - a.total),
      members: memberSummaries.map((m) => ({
        id: m.id,
        fullName: m.fullName,
        status: m.status,
        totalDeposited: m.totalDeposited,
        availableBalance: m.availableBalance,
      })),
      periods: periods.map((p) => ({
        id: p.id,
        name: p.name,
        startDate: formatDateISO(p.startDate),
        endDate: formatDateISO(p.endDate),
        isActive: p.isActive,
      })),
    });
  } catch (error) {
    return handleApiError(error, "Failed to load deposits.");
  }
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const data = depositCreateSchema.parse(body);

    const deposit = await prisma.deposit.create({
      data: {
        memberId: data.memberId,
        type: data.type,
        amount: data.amount,
        date: parseDateOnly(data.date),
        paymentMethod: data.paymentMethod,
        reference: data.reference || null,
        description: data.description || null,
      },
      include: { member: { select: { fullName: true } } },
    });

    return NextResponse.json(
      {
        deposit: {
          id: deposit.id,
          memberId: deposit.memberId,
          memberName: deposit.member.fullName,
          type: deposit.type,
          amount: toNumber(deposit.amount),
          date: formatDateISO(deposit.date),
          paymentMethod: deposit.paymentMethod,
          reference: deposit.reference,
          description: deposit.description,
          createdAt: deposit.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "Failed to record deposit.");
  }
}
