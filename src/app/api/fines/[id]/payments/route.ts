import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { finePaymentCreateSchema } from "@/lib/validation";
import { formatDateISO, fromPaisa, parseDateOnly, toNumber, toPaisa } from "@/lib/money";
import { handleApiError } from "@/lib/api-helpers";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const { id: fineId } = await context.params;
    const body = await request.json();
    const data = finePaymentCreateSchema.parse(body);

    const fine = await prisma.fine.findUnique({
      where: { id: fineId },
      include: { payments: { select: { amount: true } } },
    });

    if (!fine) {
      return NextResponse.json({ error: "Fine not found." }, { status: 404 });
    }

    const totalPaisa = toPaisa(fine.amount);
    const alreadyPaidPaisa = fine.payments.reduce((s, p) => s + toPaisa(p.amount), 0);
    const remainingPaisa = Math.max(0, totalPaisa - alreadyPaidPaisa);
    const payPaisa = toPaisa(data.amount);

    if (remainingPaisa <= 0) {
      return NextResponse.json(
        { error: "This fine has already been paid in full." },
        { status: 400 }
      );
    }

    if (payPaisa > remainingPaisa) {
      return NextResponse.json(
        {
          error: `Payment amount exceeds remaining fine balance of ৳${fromPaisa(remainingPaisa)}.`,
        },
        { status: 400 }
      );
    }

    const newPaidPaisa = alreadyPaidPaisa + payPaisa;
    const nextStatus = newPaidPaisa >= totalPaisa ? "PAID" : "PARTIAL";

    const [payment, updatedFine] = await prisma.$transaction([
      prisma.finePayment.create({
        data: {
          fineId: fine.id,
          memberId: fine.memberId,
          amount: data.amount,
          date: parseDateOnly(data.date),
          paymentMethod: data.paymentMethod,
          note: data.note || null,
        },
      }),
      prisma.fine.update({
        where: { id: fine.id },
        data: { status: nextStatus },
      }),
    ]);

    return NextResponse.json(
      {
        payment: {
          id: payment.id,
          fineId: payment.fineId,
          amount: toNumber(payment.amount),
          date: formatDateISO(payment.date),
          paymentMethod: payment.paymentMethod,
          note: payment.note,
        },
        fineStatus: updatedFine.status,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "Failed to record fine payment.");
  }
}
