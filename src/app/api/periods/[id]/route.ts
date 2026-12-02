import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { messPeriodUpdateSchema } from "@/lib/validation";
import { formatDateISO, parseDateOnly } from "@/lib/money";
import { handleApiError } from "@/lib/api-helpers";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const data = messPeriodUpdateSchema.parse(body);

    const existing = await prisma.messPeriod.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Period not found." }, { status: 404 });
    }

    const nextStart = data.startDate ?? formatDateISO(existing.startDate);
    const nextEnd = data.endDate ?? formatDateISO(existing.endDate);
    if (nextEnd < nextStart) {
      return NextResponse.json(
        { error: "End date must be on or after start date." },
        { status: 400 }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (data.isActive) {
        await tx.messPeriod.updateMany({
          where: { isActive: true, id: { not: id } },
          data: { isActive: false },
        });
      }
      return tx.messPeriod.update({
        where: { id },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.startDate !== undefined
            ? { startDate: parseDateOnly(data.startDate) }
            : {}),
          ...(data.endDate !== undefined
            ? { endDate: parseDateOnly(data.endDate) }
            : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
          ...(data.notes !== undefined ? { notes: data.notes || null } : {}),
        },
      });
    });

    return NextResponse.json({
      period: {
        id: updated.id,
        name: updated.name,
        startDate: formatDateISO(updated.startDate),
        endDate: formatDateISO(updated.endDate),
        isActive: updated.isActive,
        notes: updated.notes,
      },
    });
  } catch (error) {
    return handleApiError(error, "Failed to update mess period.");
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
    await prisma.messPeriod.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error, "Failed to delete mess period.");
  }
}
