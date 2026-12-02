import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getDashboardData, getUnifiedTransactions, resolveScope } from "@/lib/ledger";
import { handleApiError } from "@/lib/api-helpers";

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  try {
    const sp = request.nextUrl.searchParams;
    const scope = await resolveScope({
      periodId: sp.get("periodId"),
      month: sp.get("month"),
      startDate: sp.get("startDate"),
      endDate: sp.get("endDate"),
      scope: sp.get("scope"),
    });

    const [dashboard, recentTransactions] = await Promise.all([
      getDashboardData(scope),
      getUnifiedTransactions({
        startDate: scope.startDate,
        endDate: scope.endDate,
        limit: 8,
      }),
    ]);

    return NextResponse.json({
      ...dashboard,
      recentTransactions,
    });
  } catch (error) {
    return handleApiError(error, "Failed to load dashboard data.");
  }
}
