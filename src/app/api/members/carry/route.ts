import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { memberBulkCarrySchema } from "@/lib/validation";
import { handleApiError } from "@/lib/api-helpers";

export async function PUT(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const { entries } = memberBulkCarrySchema.parse(body);

    await prisma.$transaction(
      entries.map((entry) =>
        prisma.member.update({
          where: { id: entry.memberId },
          data: { previousMonthCarry: entry.previousMonthCarry },
        })
      )
    );

    return NextResponse.json({
      success: true,
      count: entries.length,
    });
  } catch (error) {
    return handleApiError(error, "Failed to update previous month carry balances.");
  }
}
