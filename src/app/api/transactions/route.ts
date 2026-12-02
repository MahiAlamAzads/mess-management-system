import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { getUnifiedTransactions, resolveScope } from "@/lib/ledger";
import { formatDateISO, fromPaisa, toPaisa } from "@/lib/money";
import { handleApiError } from "@/lib/api-helpers";

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const sp = request.nextUrl.searchParams;
    const exactDate = sp.get("date") || null;

    const scope = exactDate
      ? { mode: "custom" as const, label: exactDate }
      : await resolveScope({
          periodId: sp.get("periodId"),
          month: sp.get("month"),
          startDate: sp.get("startDate"),
          endDate: sp.get("endDate"),
          scope: sp.get("scope") ?? "all",
        });

    const [transactions, members, periods] = await Promise.all([
      getUnifiedTransactions({
        date: exactDate,
        startDate: "startDate" in scope ? scope.startDate : undefined,
        endDate: "endDate" in scope ? scope.endDate : undefined,
        memberId: sp.get("memberId"),
        type: sp.get("type"),
        search: sp.get("search"),
      }),
      prisma.member.findMany({
        orderBy: [{ sortOrder: "asc" }, { fullName: "asc" }],
      }),
      prisma.messPeriod.findMany({ orderBy: { startDate: "desc" } }),
    ]);

    let totalInPaisa = 0;
    let totalOutPaisa = 0;
    for (const tx of transactions) {
      if (tx.direction === "IN") totalInPaisa += toPaisa(tx.amount);
      if (tx.direction === "OUT") totalOutPaisa += toPaisa(tx.amount);
    }

    return NextResponse.json({
      scope,
      summary: {
        count: transactions.length,
        totalIn: fromPaisa(totalInPaisa),
        totalOut: fromPaisa(totalOutPaisa),
      },
      transactions,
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
    return handleApiError(error, "Failed to load transaction history.");
  }
}
