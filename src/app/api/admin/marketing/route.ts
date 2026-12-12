import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql, queryRows } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { revalidateStorefrontPaths } from "@/lib/cache";
import { apiErrorResponse } from "@/lib/errors";
import { slugify } from "@/lib/format";
import { recordAdminAudit } from "@/services/audit.service";
import { createDiscountOrCoupon, listDiscountsWithStats } from "@/services/discount.service";

export async function GET() {
  try {
    await requireAdmin("marketing.read");
    const [discounts, campaigns] = await Promise.all([
      listDiscountsWithStats(),
      queryRows("SELECT * FROM promotion_campaigns ORDER BY created_at DESC"),
    ]);
    return NextResponse.json({ discounts, campaigns });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const CreateSchema = z.object({
  kind: z.enum(["discount", "campaign"]).default("discount"),
  name: z.string().min(2).max(160),
  description: z.string().optional(),
  discountType: z.enum(["percentage", "fixed", "bogo", "buy_x_get_y", "free_shipping"]).optional(),
  scope: z
    .enum(["storewide", "category", "product", "first_order", "min_cart", "customer"])
    .optional(),
  value: z.number().nonnegative().optional(),
  buyQuantity: z.number().int().positive().nullable().optional(),
  getQuantity: z.number().int().positive().nullable().optional(),
  minPurchaseAmount: z.number().nonnegative().optional(),
  maxDiscountAmount: z.number().nonnegative().nullable().optional(),
  priority: z.number().int().optional(),
  isStackable: z.boolean().optional(),
  couponCode: z.string().nullable().optional(),
  usageLimit: z.number().int().positive().nullable().optional(),
  perCustomerLimit: z.number().int().positive().nullable().optional(),
  productIds: z.array(z.number().int().positive()).optional(),
  categoryIds: z.array(z.number().int().positive()).optional(),
  excludedProductIds: z.array(z.number().int().positive()).optional(),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
  campaignType: z.enum(["seasonal", "flash_sale", "collection", "clearance", "loyalty"]).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin("marketing.write");
    const body = CreateSchema.parse(await req.json());

    if (body.kind === "campaign") {
      await executeSql(
        `INSERT INTO promotion_campaigns (name, slug, description, campaign_type, starts_at, ends_at, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [
          body.name,
          slugify(body.name) + "-" + Date.now().toString().slice(-4),
          body.description ?? null,
          body.campaignType ?? "seasonal",
          body.startsAt ? new Date(body.startsAt) : null,
          body.endsAt ? new Date(body.endsAt) : null,
        ]
      );
      return NextResponse.json({ ok: true }, { status: 201 });
    }

    const created = await createDiscountOrCoupon({
      name: body.name,
      description: body.description,
      discountType: body.discountType ?? "percentage",
      scope: body.scope ?? "storewide",
      value: body.value ?? 10,
      buyQuantity: body.buyQuantity,
      getQuantity: body.getQuantity,
      minPurchaseAmount: body.minPurchaseAmount ?? 0,
      maxDiscountAmount: body.maxDiscountAmount,
      priority: body.priority ?? 10,
      isStackable: body.isStackable ?? false,
      couponCode: body.couponCode,
      usageLimit: body.usageLimit,
      perCustomerLimit: body.perCustomerLimit,
      productIds: body.productIds,
      categoryIds: body.categoryIds,
      excludedProductIds: body.excludedProductIds,
      startsAt: body.startsAt,
      endsAt: body.endsAt,
      adminUserId: admin.id,
    });
    return NextResponse.json({ discount: created }, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const ToggleSchema = z.object({
  id: z.number().int().positive(),
  isActive: z.boolean(),
});

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireAdmin("marketing.write");
    const body = ToggleSchema.parse(await req.json());
    await executeSql("UPDATE discounts SET is_active = ? WHERE id = ?", [
      body.isActive ? 1 : 0,
      body.id,
    ]);
    await recordAdminAudit({
      adminUserId: admin.id,
      action: "discount.toggle",
      entityType: "discounts",
      entityId: body.id,
      details: { isActive: body.isActive },
    });
    revalidateStorefrontPaths();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const admin = await requireAdmin("marketing.write");
    const id = Number(req.nextUrl.searchParams.get("id"));
    if (id) {
      await executeSql("DELETE FROM discounts WHERE id = ?", [id]);
      await recordAdminAudit({
        adminUserId: admin.id,
        action: "discount.delete",
        entityType: "discounts",
        entityId: id,
      });
      revalidateStorefrontPaths();
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
