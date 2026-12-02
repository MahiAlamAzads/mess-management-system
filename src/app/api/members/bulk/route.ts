import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { memberBulkStatusSchema } from "@/lib/validation";
import { handleApiError } from "@/lib/api-helpers";

export async function PATCH(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const { memberIds, status } = memberBulkStatusSchema.parse(body);

    const result = await prisma.member.updateMany({
      where: { id: { in: memberIds } },
      data: { status },
    });

    return NextResponse.json({
      success: true,
      count: result.count,
      status,
    });
  } catch (error) {
    return handleApiError(error, "Failed to update selected members.");
  }
}
