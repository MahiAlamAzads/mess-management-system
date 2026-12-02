import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";

export function handleApiError(error: unknown, fallbackMessage = "An unexpected error occurred") {
  if (error instanceof ZodError) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of error.issues) {
      const key = issue.path.join(".") || "form";
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return NextResponse.json(
      {
        error: error.issues[0]?.message || "Validation failed",
        fieldErrors,
      },
      { status: 400 }
    );
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return NextResponse.json(
        { error: "A record with this unique value already exists." },
        { status: 409 }
      );
    }
    if (error.code === "P2003") {
      return NextResponse.json(
        {
          error:
            "Cannot delete this record because it is referenced by existing financial entries.",
        },
        { status: 409 }
      );
    }
    if (error.code === "P2025") {
      return NextResponse.json({ error: "Record not found." }, { status: 404 });
    }
  }

  if (error instanceof Error) {
    if (
      error.message.startsWith("Invalid date") ||
      error.message.startsWith("Invalid month") ||
      error.message.startsWith("Invalid calendar")
    ) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[API Error]", error.message);
  } else {
    console.error("[API Error]", error);
  }

  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
