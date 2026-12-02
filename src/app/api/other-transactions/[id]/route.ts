import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { otherTransactionUpdateSchema } from "@/lib/validation";
import { formatDateISO, parseDateOnly, toNumber } from "@/lib/money";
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
    const data = otherTransactionUpdateSchema.parse(body);

    const updated = await prisma.otherTransaction.update({
      where: { id },
      data: {
        ...(data.type !== undefined ? { type: data.type } : {}),
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.amount !== undefined ? { amount: data.amount } : {}),
        ...(data.date !== undefined ? { date: parseDateOnly(data.date) } : {}),
        ...(data.category !== undefined ? { category: data.category } : {}),
        ...(data.description !== undefined
          ? { description: data.description || null }
          : {}),
        ...(data.paidByMemberId !== undefined
          ? { paidByMemberId: data.paidByMemberId || null }
          : {}),
      },
      include: { paidByMember: { select: { fullName: true } } },
    });

    return NextResponse.json({
      transaction: {
        id: updated.id,
        type: updated.type,
        title: updated.title,
        amount: toNumber(updated.amount),
        date: formatDateISO(updated.date),
        category: updated.category,
        description: updated.description,
        paidByMemberId: updated.paidByMemberId,
        paidByMemberName: updated.paidByMember?.fullName ?? null,
      },
    });
  } catch (error) {
    return handleApiError(error, "Failed to update transaction.");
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
    await prisma.otherTransaction.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error, "Failed to delete transaction.");
  }
}
