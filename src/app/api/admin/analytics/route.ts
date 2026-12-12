import { NextRequest, NextResponse } from "next/server";
import { queryRows } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/errors";
import { getBusinessAnalytics } from "@/services/analytics.service";
import { listAdminAuditLogs } from "@/services/audit.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin("orders.read");
    const days = Number(req.nextUrl.searchParams.get("days") || "30");
    const [analytics, recentActivity, unreadNotifications] = await Promise.all([
      getBusinessAnalytics(days),
      listAdminAuditLogs(15),
      queryRows(
        "SELECT * FROM notifications WHERE audience = 'admin' ORDER BY created_at DESC LIMIT 10"
      ),
    ]);
    return NextResponse.json({ ...analytics, recentActivity, notifications: unreadNotifications });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
