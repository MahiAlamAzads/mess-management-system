import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { getMemberFinancialSummaries, resolveScope } from "@/lib/ledger";
import { memberCreateSchema } from "@/lib/validation";
import { formatDateISO, parseDateOnly, toNumber } from "@/lib/money";
import { handleApiError } from "@/lib/api-helpers";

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

    let summaries = await getMemberFinancialSummaries(scope);
    const periods = await prisma.messPeriod.findMany({
      orderBy: { startDate: "desc" },
    });

    const status = sp.get("status");
    if (status === "ACTIVE" || status === "INACTIVE") {
      summaries = summaries.filter((m) => m.status === status);
    }

    const search = sp.get("search")?.trim().toLowerCase();
    if (search) {
      summaries = summaries.filter(
        (m) =>
          m.fullName.toLowerCase().includes(search) ||
          (m.phone && m.phone.toLowerCase().includes(search))
      );
    }

    return NextResponse.json({
      members: summaries,
      scope,
      periods: periods.map((p) => ({
        id: p.id,
        name: p.name,
        startDate: formatDateISO(p.startDate),
        endDate: formatDateISO(p.endDate),
        isActive: p.isActive,
      })),
    });
  } catch (error) {
    return handleApiError(error, "Failed to load members.");
  }
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const data = memberCreateSchema.parse(body);

    const agg = await prisma.member.aggregate({ _max: { sortOrder: true } });
    const nextOrder = (agg._max.sortOrder ?? 0) + 1;

    const member = await prisma.member.create({
      data: {
        fullName: data.fullName,
        phone: data.phone || null,
        joiningDate: parseDateOnly(data.joiningDate),
        status: data.status,
        initialBalance: data.initialBalance,
        previousMonthCarry: data.previousMonthCarry,
        sortOrder: nextOrder,
      },
    });

    return NextResponse.json(
      {
        member: {
          id: member.id,
          fullName: member.fullName,
          phone: member.phone,
          joiningDate: formatDateISO(member.joiningDate),
          status: member.status,
          initialBalance: toNumber(member.initialBalance),
          previousMonthCarry: toNumber(member.previousMonthCarry),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "Failed to create member.");
  }
}
