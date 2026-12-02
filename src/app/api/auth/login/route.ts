import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, setSessionCookie, verifyPassword } from "@/lib/auth";
import { loginSchema } from "@/lib/validation";
import { handleApiError } from "@/lib/api-helpers";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password } = loginSchema.parse(body);
    const normalizedEmail = email.toLowerCase();

    // Auto-bootstrap default admin if no admin user exists yet
    const adminCount = await prisma.adminUser.count();
    if (adminCount === 0) {
      const defaultEmail = (process.env.ADMIN_EMAIL || "admin@mess.local").toLowerCase();
      const defaultPassword = process.env.ADMIN_PASSWORD || "MessAdmin123!";
      const defaultName = process.env.ADMIN_NAME || "Mess Manager";
      await prisma.adminUser.create({
        data: {
          email: defaultEmail,
          name: defaultName,
          passwordHash: hashPassword(defaultPassword),
        },
      });
    }

    const admin = await prisma.adminUser.findUnique({
      where: { email: normalizedEmail },
    });

    if (!admin || !verifyPassword(password, admin.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    await setSessionCookie({
      userId: admin.id,
      email: admin.email,
      name: admin.name,
    });

    return NextResponse.json({
      user: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
      },
    });
  } catch (error) {
    return handleApiError(error, "Unable to sign in.");
  }
}
