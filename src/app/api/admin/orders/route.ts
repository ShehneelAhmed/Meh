import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql, queryRows } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/errors";
import { recordAdminAudit } from "@/services/audit.service";
import { getOrderByNumber, listOrders, updateOrderStatus } from "@/services/order.service";
import { updateShipmentRecord } from "@/services/shipping.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin("orders.read");
    const orderNumber = req.nextUrl.searchParams.get("orderNumber");
    if (orderNumber) {
      const order = await getOrderByNumber(orderNumber);
      return NextResponse.json({ order });
    }
    const [orders, returns] = await Promise.all([
      listOrders({
        status: req.nextUrl.searchParams.get("status") || undefined,
        search: req.nextUrl.searchParams.get("q") || undefined,
        limit: 100,
      }),
      queryRows(
        `SELECT r.*, o.order_number, o.customer_name, o.customer_email
         FROM returns r
         INNER JOIN orders o ON o.id = r.order_id
         ORDER BY r.created_at DESC
         LIMIT 50`
      ),
    ]);
    return NextResponse.json({ orders, returns });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const UpdateOrderSchema = z.object({
  orderId: z.number().int().positive(),
  newStatus: z
    .enum(["pending", "confirmed", "processing", "shipped", "delivered", "cancelled", "returned"])
    .optional(),
  reason: z.string().optional(),
  courierName: z.string().optional(),
  trackingNumber: z.string().optional(),
  shipmentStatus: z
    .enum([
      "pending",
      "packed",
      "dispatched",
      "in_transit",
      "out_for_delivery",
      "delivered",
      "failed_delivery",
      "returned",
    ])
    .optional(),
  codCollected: z.boolean().optional(),
  shippingCostActual: z.number().nonnegative().optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireAdmin("orders.write");
    const body = UpdateOrderSchema.parse(await req.json());

    if (body.newStatus) {
      await updateOrderStatus({
        orderId: body.orderId,
        newStatus: body.newStatus,
        reason: body.reason,
        adminUserId: admin.id,
        markCodPaid: body.codCollected,
      });
    }

    if (
      body.courierName !== undefined ||
      body.trackingNumber !== undefined ||
      body.shipmentStatus !== undefined ||
      body.codCollected !== undefined ||
      body.shippingCostActual !== undefined
    ) {
      await updateShipmentRecord({
        orderId: body.orderId,
        courierName: body.courierName,
        trackingNumber: body.trackingNumber,
        shipmentStatus: body.shipmentStatus,
        codCollected: body.codCollected,
        shippingCostActual: body.shippingCostActual,
        note: body.reason,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const ReturnRefundSchema = z.object({
  returnId: z.number().int().positive().optional(),
  returnStatus: z.enum(["requested", "approved", "rejected", "received", "completed"]).optional(),
  adminNotes: z.string().optional(),
  issueRefund: z
    .object({
      orderId: z.number().int().positive(),
      amount: z.number().positive(),
      reason: z.string().min(2),
    })
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin("orders.refund");
    const body = ReturnRefundSchema.parse(await req.json());

    if (body.returnId && body.returnStatus) {
      await executeSql(
        "UPDATE returns SET status = ?, admin_notes = COALESCE(?, admin_notes) WHERE id = ?",
        [body.returnStatus, body.adminNotes ?? null, body.returnId]
      );
      await recordAdminAudit({
        adminUserId: admin.id,
        action: "return.update",
        entityType: "returns",
        entityId: body.returnId,
        details: { status: body.returnStatus },
      });
    }

    if (body.issueRefund) {
      await executeSql(
        `INSERT INTO refunds (order_id, amount, reason, status, processed_by, processed_at)
         VALUES (?, ?, ?, 'processed', ?, NOW())`,
        [body.issueRefund.orderId, body.issueRefund.amount, body.issueRefund.reason, admin.id]
      );
      await executeSql("UPDATE orders SET payment_status = 'refunded' WHERE id = ?", [
        body.issueRefund.orderId,
      ]);
      await recordAdminAudit({
        adminUserId: admin.id,
        action: "refund.processed",
        entityType: "orders",
        entityId: body.issueRefund.orderId,
        details: body.issueRefund,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
