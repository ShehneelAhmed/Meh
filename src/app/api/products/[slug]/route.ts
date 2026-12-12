import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql, queryOne } from "@/db/pool";
import { getCurrentCustomer } from "@/lib/auth";
import { apiErrorResponse, AppError } from "@/lib/errors";
import { getProductBySlug } from "@/services/catalog.service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const product = await getProductBySlug(slug, false);
    if (!product || product.status !== "active") {
      throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");
    }
    return NextResponse.json({ product });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const ReviewSchema = z.object({
  reviewerName: z.string().min(2).max(120),
  rating: z.number().int().min(1).max(5),
  title: z.string().max(180).optional(),
  comment: z.string().min(5).max(2000),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const product = await queryOne<{ id: number }>(
      "SELECT id FROM products WHERE slug = ? AND deleted_at IS NULL LIMIT 1",
      [slug]
    );
    if (!product) throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");

    const body = ReviewSchema.parse(await req.json());
    const user = await getCurrentCustomer();

    let isVerified = 0;
    if (user) {
      const bought = await queryOne<{ id: number }>(
        `SELECT oi.id FROM order_items oi
         INNER JOIN orders o ON o.id = oi.order_id
         WHERE o.user_id = ? AND oi.product_id = ? AND o.order_status != 'cancelled'
         LIMIT 1`,
        [user.id, product.id]
      );
      if (bought) isVerified = 1;
    }

    await executeSql(
      `INSERT INTO reviews (product_id, user_id, reviewer_name, rating, title, comment, is_verified_purchase, is_approved)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        product.id,
        user?.id ?? null,
        body.reviewerName.trim(),
        body.rating,
        body.title?.trim() || null,
        body.comment.trim(),
        isVerified,
      ]
    );

    await executeSql(
      `UPDATE products
       SET rating_avg = (SELECT COALESCE(AVG(rating), 0) FROM reviews WHERE product_id = ? AND is_approved = 1),
           rating_count = (SELECT COUNT(*) FROM reviews WHERE product_id = ? AND is_approved = 1)
       WHERE id = ?`,
      [product.id, product.id, product.id]
    );

    const updated = await getProductBySlug(slug, false);
    return NextResponse.json({ product: updated }, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
