import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { resolveScope } from "@/lib/ledger";
import { fineCreateSchema } from "@/lib/validation";
import { formatDateISO, fromPaisa, parseDateOnly, toNumber, toPaisa } from "@/lib/money";
import { handleApiError } from "@/lib/api-helpers";
import { FineStatus } from "@prisma/client";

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
    const status = sp.get("status") as FineStatus | null;

    const [fines, members, periods] = await Promise.all([
      prisma.fine.findMany({
        where: {
          ...(scope.startDate && scope.endDate
            ? { date: { gte: scope.startDate, lte: scope.endDate } }
            : {}),
          ...(memberId ? { memberId } : {}),
          ...(status ? { status } : {}),
        },
        include: {
          member: { select: { id: true, fullName: true, status: true } },
          payments: { orderBy: [{ date: "desc" }, { createdAt: "desc" }] },
        },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      }),
      prisma.member.findMany({
        orderBy: [{ sortOrder: "asc" }, { fullName: "asc" }],
      }),
      prisma.messPeriod.findMany({ orderBy: { startDate: "desc" } }),
    ]);

    let totalAssignedPaisa = 0;
    let totalCollectedPaisa = 0;

    const formattedFines = fines.map((f) => {
      const amountPaisa = toPaisa(f.amount);
      const paidPaisa = f.payments.reduce((sum, p) => sum + toPaisa(p.amount), 0);
      const remainingPaisa = Math.max(0, amountPaisa - paidPaisa);
      totalAssignedPaisa += amountPaisa;
      totalCollectedPaisa += paidPaisa;

      return {
        id: f.id,
        memberId: f.memberId,
        memberName: f.member.fullName,
        amount: toNumber(f.amount),
        paidAmount: fromPaisa(paidPaisa),
        remainingAmount: fromPaisa(remainingPaisa),
        reason: f.reason,
        date: formatDateISO(f.date),
        status: f.status,
        createdAt: f.createdAt.toISOString(),
        payments: f.payments.map((p) => ({
          id: p.id,
          amount: toNumber(p.amount),
          date: formatDateISO(p.date),
          paymentMethod: p.paymentMethod,
          note: p.note,
          createdAt: p.createdAt.toISOString(),
        })),
      };
    });

    return NextResponse.json({
      scope,
      summary: {
        totalAssigned: fromPaisa(totalAssignedPaisa),
        totalCollected: fromPaisa(totalCollectedPaisa),
        totalOutstanding: fromPaisa(Math.max(0, totalAssignedPaisa - totalCollectedPaisa)),
        count: formattedFines.length,
        unpaidCount: formattedFines.filter((f) => f.status !== "PAID").length,
      },
      fines: formattedFines,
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
    return handleApiError(error, "Failed to load fines.");
  }
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const data = fineCreateSchema.parse(body);

    const fine = await prisma.fine.create({
      data: {
        memberId: data.memberId,
        amount: data.amount,
        reason: data.reason,
        date: parseDateOnly(data.date),
        status: "UNPAID",
      },
      include: { member: { select: { fullName: true } } },
    });

    return NextResponse.json(
      {
        fine: {
          id: fine.id,
          memberId: fine.memberId,
          memberName: fine.member.fullName,
          amount: toNumber(fine.amount),
          paidAmount: 0,
          remainingAmount: toNumber(fine.amount),
          reason: fine.reason,
          date: formatDateISO(fine.date),
          status: fine.status,
          payments: [],
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "Failed to assign fine.");
  }
}
