import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import {
  dailyExpenseBatchSchema,
  dailyExpenseCreateSchema,
} from "@/lib/validation";
import {
  formatDateISO,
  fromPaisa,
  getCurrentMonthISO,
  getMonthRange,
  getTodayISO,
  parseDateOnly,
  toNumber,
  toPaisa,
} from "@/lib/money";
import { handleApiError } from "@/lib/api-helpers";

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const sp = request.nextUrl.searchParams;
    const dateStr = sp.get("date") || getTodayISO();
    const monthStr = sp.get("month") || dateStr.slice(0, 7) || getCurrentMonthISO();

    const selectedDate = parseDateOnly(dateStr);
    const monthRange = getMonthRange(monthStr);

    const [activeMembers, allMembers, dayEntries, monthEntries] = await Promise.all([
      prisma.member.findMany({
        where: { status: "ACTIVE" },
        orderBy: [{ sortOrder: "asc" }, { fullName: "asc" }],
      }),
      prisma.member.findMany({
        orderBy: [{ sortOrder: "asc" }, { fullName: "asc" }],
      }),
      prisma.dailyExpense.findMany({
        where: { date: selectedDate },
        include: { member: { select: { id: true, fullName: true, status: true } } },
        orderBy: [{ createdAt: "asc" }],
      }),
      prisma.dailyExpense.findMany({
        where: { date: { gte: monthRange.start, lte: monthRange.end } },
        include: { member: { select: { id: true, fullName: true } } },
        orderBy: [{ date: "desc" }, { createdAt: "asc" }],
      }),
    ]);

    const dayTotalPaisa = dayEntries.reduce((s, e) => s + toPaisa(e.amount), 0);

    // Existing totals per member for the selected date (for duplicate protection)
    const memberDateTotals: Record<string, { total: number; count: number }> = {};
    for (const e of dayEntries) {
      const prev = memberDateTotals[e.memberId] ?? { total: 0, count: 0 };
      prev.total = fromPaisa(toPaisa(prev.total) + toPaisa(e.amount));
      prev.count += 1;
      memberDateTotals[e.memberId] = prev;
    }

    // Group monthly history by date
    const monthByDateMap = new Map<
      string,
      {
        date: string;
        totalPaisa: number;
        entryCount: number;
        byMember: Record<string, { memberId: string; memberName: string; amountPaisa: number }>;
      }
    >();

    let monthTotalPaisa = 0;
    for (const e of monthEntries) {
      const dISO = formatDateISO(e.date);
      const p = toPaisa(e.amount);
      monthTotalPaisa += p;

      let bucket = monthByDateMap.get(dISO);
      if (!bucket) {
        bucket = { date: dISO, totalPaisa: 0, entryCount: 0, byMember: {} };
        monthByDateMap.set(dISO, bucket);
      }
      bucket.totalPaisa += p;
      bucket.entryCount += 1;
      if (!bucket.byMember[e.memberId]) {
        bucket.byMember[e.memberId] = {
          memberId: e.memberId,
          memberName: e.member.fullName,
          amountPaisa: 0,
        };
      }
      bucket.byMember[e.memberId].amountPaisa += p;
    }

    const monthlyHistory = Array.from(monthByDateMap.values())
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((b) => ({
        date: b.date,
        total: fromPaisa(b.totalPaisa),
        entryCount: b.entryCount,
        members: Object.values(b.byMember)
          .map((m) => ({
            memberId: m.memberId,
            memberName: m.memberName,
            amount: fromPaisa(m.amountPaisa),
          }))
          .sort((a, b) => a.memberName.localeCompare(b.memberName)),
      }));

    return NextResponse.json({
      date: dateStr,
      month: monthStr,
      monthLabel: monthRange.label,
      dayTotal: fromPaisa(dayTotalPaisa),
      monthTotal: fromPaisa(monthTotalPaisa),
      activeMembers: activeMembers.map((m) => ({
        id: m.id,
        fullName: m.fullName,
        status: m.status,
      })),
      allMembers: allMembers.map((m) => ({
        id: m.id,
        fullName: m.fullName,
        status: m.status,
      })),
      memberDateTotals,
      entries: dayEntries.map((e) => ({
        id: e.id,
        memberId: e.memberId,
        memberName: e.member.fullName,
        memberStatus: e.member.status,
        amount: toNumber(e.amount),
        date: formatDateISO(e.date),
        note: e.note,
        createdAt: e.createdAt.toISOString(),
      })),
      monthlyHistory,
    });
  } catch (error) {
    return handleApiError(error, "Failed to load daily expenses.");
  }
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();

    // Batch daily entry mode
    if (Array.isArray(body?.entries)) {
      const data = dailyExpenseBatchSchema.parse(body);
      const dateObj = parseDateOnly(data.date);
      const memberIds = Array.from(new Set(data.entries.map((e) => e.memberId)));

      // Check existing entries on this date for duplicate prevention
      const existing = await prisma.dailyExpense.findMany({
        where: { date: dateObj, memberId: { in: memberIds } },
        include: { member: { select: { id: true, fullName: true } } },
      });

      if (data.mode === "append" && !data.allowDuplicate && existing.length > 0) {
        const dupNames = Array.from(new Set(existing.map((e) => e.member.fullName)));
        return NextResponse.json(
          {
            error: `Expense entries already exist on ${data.date} for: ${dupNames.join(", ")}. Confirm to add additional records or replace that date's entries.`,
            code: "DUPLICATE_DATE_ENTRIES",
            duplicateMembers: dupNames,
          },
          { status: 409 }
        );
      }

      const created = await prisma.$transaction(async (tx) => {
        if (data.mode === "replace_date") {
          await tx.dailyExpense.deleteMany({
            where: { date: dateObj, memberId: { in: memberIds } },
          });
        }
        return Promise.all(
          data.entries.map((entry) =>
            tx.dailyExpense.create({
              data: {
                memberId: entry.memberId,
                amount: entry.amount,
                date: dateObj,
                note: entry.note || null,
              },
              include: { member: { select: { fullName: true } } },
            })
          )
        );
      });

      return NextResponse.json(
        {
          count: created.length,
          entries: created.map((e) => ({
            id: e.id,
            memberId: e.memberId,
            memberName: e.member.fullName,
            amount: toNumber(e.amount),
            date: formatDateISO(e.date),
            note: e.note,
          })),
        },
        { status: 201 }
      );
    }

    // Single entry mode
    const data = dailyExpenseCreateSchema.parse(body);
    const dateObj = parseDateOnly(data.date);

    if (!data.allowDuplicate) {
      const existing = await prisma.dailyExpense.findFirst({
        where: { memberId: data.memberId, date: dateObj },
        include: { member: { select: { fullName: true } } },
      });
      if (existing) {
        return NextResponse.json(
          {
            error: `${existing.member.fullName} already has a daily expense entry on ${data.date}. Confirm if you want to add another record on the same date.`,
            code: "DUPLICATE_DATE_ENTRIES",
            duplicateMembers: [existing.member.fullName],
          },
          { status: 409 }
        );
      }
    }

    const entry = await prisma.dailyExpense.create({
      data: {
        memberId: data.memberId,
        amount: data.amount,
        date: dateObj,
        note: data.note || null,
      },
      include: { member: { select: { fullName: true } } },
    });

    return NextResponse.json(
      {
        entry: {
          id: entry.id,
          memberId: entry.memberId,
          memberName: entry.member.fullName,
          amount: toNumber(entry.amount),
          date: formatDateISO(entry.date),
          note: entry.note,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "Failed to save daily expense.");
  }
}
