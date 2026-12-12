import { NextRequest, NextResponse } from "next/server";
import { queryOne } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { apiErrorResponse, AppError } from "@/lib/errors";
import { getProductBySlug, softDeleteProduct } from "@/services/catalog.service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin("products.read");
    const { id } = await context.params;
    const productId = Number(id);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new AppError("Invalid product ID", 400, "INVALID_ID");
    }
    const row = await queryOne<{ slug: string }>(
      "SELECT slug FROM products WHERE id = ? AND deleted_at IS NULL LIMIT 1",
      [productId]
    );
    if (!row) throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");
    const product = await getProductBySlug(row.slug, true);
    return NextResponse.json({ product });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin("products.delete");
    const { id } = await context.params;
    const productId = Number(id);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new AppError("Invalid product ID", 400, "INVALID_ID");
    }
    await softDeleteProduct(productId, admin.id);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
