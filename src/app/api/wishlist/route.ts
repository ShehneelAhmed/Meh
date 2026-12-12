import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql, queryOne, queryRows } from "@/db/pool";
import { getCurrentCustomer, WISHLIST_TOKEN_COOKIE } from "@/lib/auth";
import { env } from "@/lib/env";
import { apiErrorResponse } from "@/lib/errors";

async function getOrCreateWishlist() {
  const user = await getCurrentCustomer();
  const cookieStore = await cookies();
  const token = cookieStore.get(WISHLIST_TOKEN_COOKIE)?.value;

  if (user) {
    const existing = await queryOne<any>("SELECT * FROM wishlists WHERE user_id = ? LIMIT 1", [
      user.id,
    ]);
    if (existing) return existing;
  }
  if (token) {
    const byToken = await queryOne<any>(
      "SELECT * FROM wishlists WHERE wishlist_token = ? LIMIT 1",
      [token]
    );
    if (byToken) return byToken;
  }

  const newToken = token || crypto.randomUUID();
  const res = await executeSql(
    "INSERT INTO wishlists (user_id, wishlist_token) VALUES (?, ?)",
    [user?.id ?? null, newToken]
  );
  return { id: res.insertId, wishlist_token: newToken };
}

async function fetchWishlistItems(wishlistId: number) {
  return queryRows(
    `SELECT p.id, p.name, p.slug, p.original_price, p.sale_price, p.fit_type,
            (SELECT image_url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS primary_image,
            (SELECT COALESCE(SUM(i.quantity_available), 0) FROM product_variants pv LEFT JOIN inventory i ON i.variant_id = pv.id WHERE pv.product_id = p.id AND pv.is_active = 1) AS total_stock
     FROM wishlist_items wi
     INNER JOIN products p ON p.id = wi.product_id
     WHERE wi.wishlist_id = ? AND p.deleted_at IS NULL AND p.status = 'active'
     ORDER BY wi.created_at DESC`,
    [wishlistId]
  );
}

export async function GET() {
  try {
    const wl = await getOrCreateWishlist();
    const items = await fetchWishlistItems(wl.id);
    const res = NextResponse.json({ items, productIds: items.map((i: any) => i.id) });
    res.cookies.set(WISHLIST_TOKEN_COOKIE, wl.wishlist_token, {
      httpOnly: true,
      sameSite: "lax",
      secure: env.nodeEnv === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 60,
    });
    return res;
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const ToggleSchema = z.object({ productId: z.number().int().positive() });

export async function POST(req: NextRequest) {
  try {
    const body = ToggleSchema.parse(await req.json());
    const wl = await getOrCreateWishlist();
    const exists = await queryOne<{ id: number }>(
      "SELECT id FROM wishlist_items WHERE wishlist_id = ? AND product_id = ? LIMIT 1",
      [wl.id, body.productId]
    );
    let saved = false;
    if (exists) {
      await executeSql("DELETE FROM wishlist_items WHERE id = ?", [exists.id]);
    } else {
      await executeSql("INSERT INTO wishlist_items (wishlist_id, product_id) VALUES (?, ?)", [
        wl.id,
        body.productId,
      ]);
      saved = true;
    }
    const items = await fetchWishlistItems(wl.id);
    const res = NextResponse.json({
      saved,
      items,
      productIds: items.map((i: any) => i.id),
    });
    res.cookies.set(WISHLIST_TOKEN_COOKIE, wl.wishlist_token, {
      httpOnly: true,
      sameSite: "lax",
      secure: env.nodeEnv === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 60,
    });
    return res;
  } catch (err) {
    return apiErrorResponse(err);
  }
}
