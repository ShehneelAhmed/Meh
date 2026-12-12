import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { CART_TOKEN_COOKIE, getCurrentCustomer } from "@/lib/auth";
import { apiErrorResponse, AppError } from "@/lib/errors";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";
import { placeOrder } from "@/services/order.service";

const CheckoutSchema = z.object({
  customerName: z.string().min(2).max(150),
  customerEmail: z.string().email().max(191),
  customerPhone: z.string().min(7).max(30),
  shippingCity: z.string().min(2).max(100),
  shippingAddress: z.string().min(6).max(500),
  postalCode: z.string().max(20).optional(),
  orderNotes: z.string().max(500).optional(),
  couponCode: z.string().max(60).nullable().optional(),
  paymentMethod: z.enum(["cod", "safepay"]),
  idempotencyKey: z.string().max(100).optional(),
  items: z
    .array(
      z.object({
        variantId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(25),
      })
    )
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    if (!verifySameOrigin(req)) throw new AppError("Invalid origin", 403, "CSRF_BLOCKED");
    const ip = getClientIp(req);
    const rl = checkRateLimit(`checkout:${ip}`, 12, 60_000);
    if (!rl.allowed) throw new AppError("Too many checkout attempts", 429, "RATE_LIMITED");

    const body = CheckoutSchema.parse(await req.json());
    const user = await getCurrentCustomer();
    const cookieStore = await cookies();
    const cartToken = cookieStore.get(CART_TOKEN_COOKIE)?.value ?? null;

    const result = await placeOrder({
      ...body,
      userId: user?.id ?? null,
      cartToken,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
