import { NextRequest, NextResponse } from "next/server";
import { apiErrorResponse, AppError } from "@/lib/errors";
import { verifySafepayPaymentStatus } from "@/services/payment.service";

export async function GET(req: NextRequest) {
  try {
    const orderNumber = req.nextUrl.searchParams.get("orderNumber");
    if (!orderNumber) throw new AppError("orderNumber is required", 400, "MISSING_ORDER");
    const result = await verifySafepayPaymentStatus(orderNumber);
    return NextResponse.json(result);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
