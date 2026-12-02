import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireAdminApi, verifyPassword } from "@/lib/auth";
import { changePasswordSchema } from "@/lib/validation";
import { handleApiError } from "@/lib/api-helpers";

export async function POST(request: NextRequest) {
  const { session, errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const { currentPassword, newPassword } = changePasswordSchema.parse(body);

    const admin = await prisma.adminUser.findUnique({
      where: { id: session.userId },
    });
    if (!admin || !verifyPassword(currentPassword, admin.passwordHash)) {
      return NextResponse.json(
        { error: "Current password is incorrect." },
        { status: 400 }
      );
    }

    await prisma.adminUser.update({
      where: { id: admin.id },
      data: { passwordHash: hashPassword(newPassword) },
    });

    return NextResponse.json({ success: true, message: "Password updated successfully." });
  } catch (error) {
    return handleApiError(error, "Unable to update password.");
  }
}
