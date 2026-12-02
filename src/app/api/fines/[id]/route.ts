import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { recalculateFineStatus } from "@/lib/ledger";
import { fineUpdateSchema } from "@/lib/validation";
import { formatDateISO, parseDateOnly, toNumber, toPaisa } from "@/lib/money";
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
    const data = fineUpdateSchema.parse(body);

    const existing = await prisma.fine.findUnique({
      where: { id },
      include: { payments: { select: { amount: true } } },
    });
    if (!existing) {
      return NextResponse.json({ error: "Fine not found." }, { status: 404 });
    }

    if (data.amount !== undefined) {
      const paidPaisa = existing.payments.reduce((s, p) => s + toPaisa(p.amount), 0);
      if (toPaisa(data.amount) < paidPaisa) {
        return NextResponse.json(
          {
            error: `Fine amount cannot be less than the already-paid amount (৳${(paidPaisa / 100).toFixed(2)}).`,
          },
          { status: 400 }
        );
      }
    }

    await prisma.fine.update({
      where: { id },
      data: {
        ...(data.amount !== undefined ? { amount: data.amount } : {}),
        ...(data.reason !== undefined ? { reason: data.reason } : {}),
        ...(data.date !== undefined ? { date: parseDateOnly(data.date) } : {}),
      },
    });

    const refreshed = await recalculateFineStatus(id);

    return NextResponse.json({
      fine: refreshed
        ? {
            id: refreshed.id,
            amount: toNumber(refreshed.amount),
            reason: refreshed.reason,
            date: formatDateISO(refreshed.date),
            status: refreshed.status,
          }
        : null,
    });
  } catch (error) {
    return handleApiError(error, "Failed to update fine.");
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
    await prisma.fine.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error, "Failed to delete fine.");
  }
}
