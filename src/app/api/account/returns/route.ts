import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql, queryOne, queryRows } from "@/db/pool";
import { requireCustomer } from "@/lib/auth";
import { apiErrorResponse, AppError } from "@/lib/errors";

export async function GET() {
  try {
    const user = await requireCustomer();
    const returns = await queryRows(
      `SELECT r.*, o.order_number
       FROM returns r
       INNER JOIN orders o ON o.id = r.order_id
       WHERE r.user_id = ?
       ORDER BY r.created_at DESC`,
      [user.id]
    );
    return NextResponse.json({ returns });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const ReturnSchema = z.object({
  orderNumber: z.string().min(3),
  requestType: z.enum(["return", "exchange"]).default("return"),
  reason: z.string().min(5).max(1000),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireCustomer();
    const body = ReturnSchema.parse(await req.json());
    const order = await queryOne<{ id: number; order_status: string }>(
      "SELECT id, order_status FROM orders WHERE order_number = ? AND user_id = ? LIMIT 1",
      [body.orderNumber.trim(), user.id]
    );
    if (!order) throw new AppError("Order not found in your account", 404, "ORDER_NOT_FOUND");
    if (order.order_status !== "delivered") {
      throw new AppError("Returns can only be requested for delivered orders", 400, "NOT_DELIVERED");
    }

    await executeSql(
      `INSERT INTO returns (order_id, user_id, request_type, reason, status)
       VALUES (?, ?, ?, ?, 'requested')`,
      [order.id, user.id, body.requestType, body.reason.trim()]
    );
    return NextResponse.json({ submitted: true }, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
