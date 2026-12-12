import { NextRequest, NextResponse } from "next/server";
import { getCurrentCustomer } from "@/lib/auth";
import { apiErrorResponse, AppError } from "@/lib/errors";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { getOrderByNumber, listOrders } from "@/services/order.service";

export async function GET(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`track:${ip}`, 30, 60_000);
    if (!rl.allowed) throw new AppError("Too many tracking requests", 429, "RATE_LIMITED");

    const orderNumber = req.nextUrl.searchParams.get("orderNumber")?.trim();
    const email = req.nextUrl.searchParams.get("email")?.trim().toLowerCase();
    const user = await getCurrentCustomer();

    if (!orderNumber) {
      if (!user) {
        throw new AppError("Order number and email are required", 400, "MISSING_PARAMS");
      }
      const orders = await listOrders({ userId: user.id, limit: 30 });
      return NextResponse.json({ orders });
    }

    const order = await getOrderByNumber(orderNumber);
    if (!order) {
      throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
    }

    const isOwner = user && order.user_id === user.id;
    const emailMatches = email && order.customer_email.toLowerCase() === email;
    if (!isOwner && !emailMatches) {
      // Never expose customer address, phone, or order details to unauthorized users
      throw new AppError(
        "Please provide the email address used at checkout to view this order.",
        403,
        "ORDER_VERIFICATION_REQUIRED"
      );
    }

    return NextResponse.json({ order });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
