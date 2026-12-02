import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { memberReorderSchema } from "@/lib/validation";
import { handleApiError } from "@/lib/api-helpers";

export async function PUT(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const { orderedIds } = memberReorderSchema.parse(body);

    const existingMembers = await prisma.member.findMany({
      where: { id: { in: orderedIds } },
      select: { id: true },
    });

    if (existingMembers.length !== orderedIds.length) {
      return NextResponse.json(
        { error: "One or more member IDs do not exist." },
        { status: 400 }
      );
    }

    await prisma.$transaction(
      orderedIds.map((id, idx) =>
        prisma.member.update({
          where: { id },
          data: { sortOrder: idx + 1 },
        })
      )
    );

    return NextResponse.json({
      success: true,
      count: orderedIds.length,
    });
  } catch (error) {
    return handleApiError(error, "Failed to save member sort order.");
  }
}
