import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql } from "@/db/pool";
import { CART_TOKEN_COOKIE, getCurrentCustomer } from "@/lib/auth";
import { env } from "@/lib/env";
import { apiErrorResponse } from "@/lib/errors";
import {
  addToCart,
  getCartDetails,
  getOrCreateCart,
  updateCartItemQuantity,
} from "@/services/order.service";

async function resolveCartContext() {
  const user = await getCurrentCustomer();
  const cookieStore = await cookies();
  const cartToken = cookieStore.get(CART_TOKEN_COOKIE)?.value ?? null;
  return { userId: user?.id ?? null, cartToken };
}

function attachCartCookie(res: NextResponse, cartToken: string) {
  res.cookies.set(CART_TOKEN_COOKIE, cartToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.nodeEnv === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await resolveCartContext();
    const city = req.nextUrl.searchParams.get("city") || undefined;
    const cart = await getCartDetails({ ...ctx, city });
    return attachCartCookie(NextResponse.json({ cart }), cart.cartToken);
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const AddSchema = z.object({
  variantId: z.number().int().positive(),
  quantity: z.number().int().min(1).max(25).default(1),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await resolveCartContext();
    const body = AddSchema.parse(await req.json());
    const cart = await addToCart({ ...ctx, variantId: body.variantId, quantity: body.quantity });
    return attachCartCookie(NextResponse.json({ cart }), cart.cartToken);
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const PatchSchema = z.object({
  variantId: z.number().int().positive().optional(),
  quantity: z.number().int().min(0).max(50).optional(),
  couponCode: z.string().max(60).nullable().optional(),
  city: z.string().max(100).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await resolveCartContext();
    const body = PatchSchema.parse(await req.json());

    if (body.couponCode !== undefined) {
      const cartRow = await getOrCreateCart(ctx);
      await executeSql("UPDATE carts SET coupon_code = ? WHERE id = ?", [
        body.couponCode ? body.couponCode.trim().toUpperCase() : null,
        cartRow.id,
      ]);
    }

    let cart;
    if (body.variantId !== undefined && body.quantity !== undefined) {
      cart = await updateCartItemQuantity({
        ...ctx,
        variantId: body.variantId,
        quantity: body.quantity,
      });
    } else {
      cart = await getCartDetails({ ...ctx, city: body.city });
    }

    return attachCartCookie(NextResponse.json({ cart }), cart.cartToken);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
