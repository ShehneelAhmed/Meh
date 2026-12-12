import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql, queryRows } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/errors";
import { listOrders } from "@/services/order.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin("customers.read");
    const q = req.nextUrl.searchParams.get("q")?.trim();
    const customerId = req.nextUrl.searchParams.get("customerId");

    if (customerId) {
      const orders = await listOrders({ userId: Number(customerId), limit: 50 });
      return NextResponse.json({ orders });
    }

    const search = q ? `%${q}%` : "%";
    const [customers, supportMessages] = await Promise.all([
      queryRows(
        `SELECT u.id, u.full_name, u.email, u.phone, u.is_active, u.last_login_at, u.created_at,
                COUNT(o.id) AS order_count,
                COALESCE(SUM(CASE WHEN o.order_status != 'cancelled' THEN o.grand_total ELSE 0 END), 0) AS total_spent
         FROM users u
         LEFT JOIN orders o ON o.user_id = u.id
         WHERE u.user_type = 'customer' AND u.deleted_at IS NULL
           AND (u.full_name LIKE ? OR u.email LIKE ? OR COALESCE(u.phone, '') LIKE ?)
         GROUP BY u.id
         ORDER BY u.created_at DESC
         LIMIT 100`,
        [search, search, search]
      ),
      queryRows("SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 50"),
    ]);

    return NextResponse.json({ customers, supportMessages });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const SupportSchema = z.object({
  messageId: z.number().int().positive(),
  status: z.enum(["new", "in_progress", "resolved"]),
  adminNotes: z.string().optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    await requireAdmin("customers.write");
    const body = SupportSchema.parse(await req.json());
    await executeSql(
      "UPDATE contact_messages SET status = ?, admin_notes = COALESCE(?, admin_notes) WHERE id = ?",
      [body.status, body.adminNotes ?? null, body.messageId]
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
