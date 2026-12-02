import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { dailyExpenseUpdateSchema } from "@/lib/validation";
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
    const data = dailyExpenseUpdateSchema.parse(body);

    const updated = await prisma.dailyExpense.update({
      where: { id },
      data: {
        ...(data.memberId !== undefined ? { memberId: data.memberId } : {}),
        ...(data.amount !== undefined ? { amount: data.amount } : {}),
        ...(data.date !== undefined ? { date: parseDateOnly(data.date) } : {}),
        ...(data.note !== undefined ? { note: data.note || null } : {}),
      },
      include: { member: { select: { fullName: true } } },
    });

    return NextResponse.json({
      entry: {
        id: updated.id,
        memberId: updated.memberId,
        memberName: updated.member.fullName,
        amount: toNumber(updated.amount),
        date: formatDateISO(updated.date),
        note: updated.note,
      },
    });
  } catch (error) {
    return handleApiError(error, "Failed to update daily expense.");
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
    await prisma.dailyExpense.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error, "Failed to delete daily expense.");
  }
}
