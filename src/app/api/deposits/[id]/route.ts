import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { depositUpdateSchema } from "@/lib/validation";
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
    const data = depositUpdateSchema.parse(body);

    const updated = await prisma.deposit.update({
      where: { id },
      data: {
        ...(data.memberId !== undefined ? { memberId: data.memberId } : {}),
        ...(data.type !== undefined ? { type: data.type } : {}),
        ...(data.amount !== undefined ? { amount: data.amount } : {}),
        ...(data.date !== undefined ? { date: parseDateOnly(data.date) } : {}),
        ...(data.paymentMethod !== undefined
          ? { paymentMethod: data.paymentMethod }
          : {}),
        ...(data.reference !== undefined ? { reference: data.reference || null } : {}),
        ...(data.description !== undefined
          ? { description: data.description || null }
          : {}),
      },
      include: { member: { select: { fullName: true } } },
    });

    return NextResponse.json({
      deposit: {
        id: updated.id,
        memberId: updated.memberId,
        memberName: updated.member.fullName,
        type: updated.type,
        amount: toNumber(updated.amount),
        date: formatDateISO(updated.date),
        paymentMethod: updated.paymentMethod,
        reference: updated.reference,
        description: updated.description,
      },
    });
  } catch (error) {
    return handleApiError(error, "Failed to update deposit.");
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
    await prisma.deposit.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error, "Failed to delete deposit.");
  }
}
