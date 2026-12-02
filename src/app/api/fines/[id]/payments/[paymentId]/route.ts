import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { recalculateFineStatus } from "@/lib/ledger";
import { handleApiError } from "@/lib/api-helpers";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string; paymentId: string }> }
) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const { id: fineId, paymentId } = await context.params;
    const payment = await prisma.finePayment.findUnique({
      where: { id: paymentId },
    });

    if (!payment || payment.fineId !== fineId) {
      return NextResponse.json(
        { error: "Fine payment record not found." },
        { status: 404 }
      );
    }

    await prisma.finePayment.delete({ where: { id: paymentId } });
    const updatedFine = await recalculateFineStatus(fineId);

    return NextResponse.json({
      success: true,
      fineStatus: updatedFine?.status ?? null,
    });
  } catch (error) {
    return handleApiError(error, "Failed to delete fine payment.");
  }
}
