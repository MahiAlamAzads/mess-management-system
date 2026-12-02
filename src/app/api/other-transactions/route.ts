import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { resolveScope } from "@/lib/ledger";
import { otherTransactionCreateSchema } from "@/lib/validation";
import {
  EXPENSE_CATEGORY_LABELS,
  formatDateISO,
  fromPaisa,
  parseDateOnly,
  toNumber,
  toPaisa,
} from "@/lib/money";
import { handleApiError } from "@/lib/api-helpers";
import { ExpenseCategory, OtherTransactionType } from "@prisma/client";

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

    const type = sp.get("type") as OtherTransactionType | null;
    const category = sp.get("category") as ExpenseCategory | null;
    const search = sp.get("search")?.trim().toLowerCase();

    const [rows, members, periods] = await Promise.all([
      prisma.otherTransaction.findMany({
        where: {
          ...(scope.startDate && scope.endDate
            ? { date: { gte: scope.startDate, lte: scope.endDate } }
            : {}),
          ...(type ? { type } : {}),
          ...(category ? { category } : {}),
        },
        include: { paidByMember: { select: { id: true, fullName: true } } },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      }),
      prisma.member.findMany({
        orderBy: [{ sortOrder: "asc" }, { fullName: "asc" }],
      }),
      prisma.messPeriod.findMany({ orderBy: { startDate: "desc" } }),
    ]);

    const filtered = search
      ? rows.filter(
          (r) =>
            r.title.toLowerCase().includes(search) ||
            (r.description && r.description.toLowerCase().includes(search)) ||
            (r.paidByMember?.fullName.toLowerCase().includes(search) ?? false)
        )
      : rows;

    let totalExpensePaisa = 0;
    let totalIncomePaisa = 0;
    const catMap = new Map<string, number>();

    for (const r of filtered) {
      const p = toPaisa(r.amount);
      if (r.type === "EXPENSE") {
        totalExpensePaisa += p;
        catMap.set(r.category, (catMap.get(r.category) ?? 0) + p);
      } else {
        totalIncomePaisa += p;
      }
    }

    return NextResponse.json({
      scope,
      summary: {
        totalSharedExpenses: fromPaisa(totalExpensePaisa),
        totalOtherIncome: fromPaisa(totalIncomePaisa),
        netShared: fromPaisa(totalIncomePaisa - totalExpensePaisa),
        count: filtered.length,
      },
      categoryBreakdown: Array.from(catMap.entries())
        .map(([cat, paisa]) => ({
          category: cat,
          label: EXPENSE_CATEGORY_LABELS[cat] ?? cat,
          amount: fromPaisa(paisa),
        }))
        .sort((a, b) => b.amount - a.amount),
      transactions: filtered.map((r) => ({
        id: r.id,
        type: r.type,
        title: r.title,
        amount: toNumber(r.amount),
        date: formatDateISO(r.date),
        category: r.category,
        categoryLabel: EXPENSE_CATEGORY_LABELS[r.category] ?? r.category,
        description: r.description,
        paidByMemberId: r.paidByMemberId,
        paidByMemberName: r.paidByMember?.fullName ?? null,
        createdAt: r.createdAt.toISOString(),
      })),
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
    return handleApiError(error, "Failed to load shared expenses and income.");
  }
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const data = otherTransactionCreateSchema.parse(body);

    const record = await prisma.otherTransaction.create({
      data: {
        type: data.type,
        title: data.title,
        amount: data.amount,
        date: parseDateOnly(data.date),
        category: data.category,
        description: data.description || null,
        paidByMemberId: data.paidByMemberId || null,
      },
      include: { paidByMember: { select: { fullName: true } } },
    });

    return NextResponse.json(
      {
        transaction: {
          id: record.id,
          type: record.type,
          title: record.title,
          amount: toNumber(record.amount),
          date: formatDateISO(record.date),
          category: record.category,
          description: record.description,
          paidByMemberId: record.paidByMemberId,
          paidByMemberName: record.paidByMember?.fullName ?? null,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "Failed to save transaction.");
  }
}
