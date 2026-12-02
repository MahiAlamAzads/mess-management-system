import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { messPeriodCreateSchema } from "@/lib/validation";
import { formatDateISO, parseDateOnly } from "@/lib/money";
import { handleApiError } from "@/lib/api-helpers";

export async function GET() {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const periods = await prisma.messPeriod.findMany({
      orderBy: [{ isActive: "desc" }, { startDate: "desc" }],
    });

    return NextResponse.json({
      periods: periods.map((p) => ({
        id: p.id,
        name: p.name,
        startDate: formatDateISO(p.startDate),
        endDate: formatDateISO(p.endDate),
        isActive: p.isActive,
        notes: p.notes,
        createdAt: p.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error, "Failed to load mess periods.");
  }
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const data = messPeriodCreateSchema.parse(body);

    const period = await prisma.$transaction(async (tx) => {
      if (data.isActive) {
        await tx.messPeriod.updateMany({
          where: { isActive: true },
          data: { isActive: false },
        });
      }
      return tx.messPeriod.create({
        data: {
          name: data.name,
          startDate: parseDateOnly(data.startDate),
          endDate: parseDateOnly(data.endDate),
          isActive: data.isActive,
          notes: data.notes || null,
        },
      });
    });

    return NextResponse.json(
      {
        period: {
          id: period.id,
          name: period.name,
          startDate: formatDateISO(period.startDate),
          endDate: formatDateISO(period.endDate),
          isActive: period.isActive,
          notes: period.notes,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "Failed to create mess period.");
  }
}
