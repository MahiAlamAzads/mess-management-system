import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { resolveScope } from "@/lib/ledger";
import { depositCreateSchema } from "@/lib/validation";
import { formatDateISO, fromPaisa, parseDateOnly, toNumber, toPaisa } from "@/lib/money";
import { handleApiError } from "@/lib/api-helpers";
import { PaymentMethod } from "@prisma/client";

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

    const [deposits, members, periods] = await Promise.all([
      prisma.deposit.findMany({
        where: {
          ...(scope.startDate && scope.endDate
            ? { date: { gte: scope.startDate, lte: scope.endDate } }
            : {}),
          ...(memberId ? { memberId } : {}),
          ...(paymentMethod ? { paymentMethod } : {}),
        },
        include: { member: { select: { id: true, fullName: true, status: true } } },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      }),
      prisma.member.findMany({
        orderBy: [{ sortOrder: "asc" }, { fullName: "asc" }],
      }),
      prisma.messPeriod.findMany({ orderBy: { startDate: "desc" } }),
    ]);

    let totalPaisa = 0;
    const byMemberMap = new Map<string, { memberId: string; memberName: string; totalPaisa: number; count: number }>();

    for (const d of deposits) {
      const p = toPaisa(d.amount);
      totalPaisa += p;
      const cur = byMemberMap.get(d.memberId) ?? {
        memberId: d.memberId,
        memberName: d.member.fullName,
        totalPaisa: 0,
        count: 0,
      };
      cur.totalPaisa += p;
      cur.count += 1;
      byMemberMap.set(d.memberId, cur);
    }

    return NextResponse.json({
      scope,
      totalDeposits: fromPaisa(totalPaisa),
      deposits: deposits.map((d) => ({
        id: d.id,
        memberId: d.memberId,
        memberName: d.member.fullName,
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
          total: fromPaisa(m.totalPaisa),
          count: m.count,
        }))
        .sort((a, b) => b.total - a.total),
      members: members.map((m) => ({
        id: m.id,
        fullName: m.fullName,
        status: m.status,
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
