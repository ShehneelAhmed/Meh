import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { revalidateStorefrontPaths } from "@/lib/cache";
import { apiErrorResponse } from "@/lib/errors";
import { recordAdminAudit } from "@/services/audit.service";
import {
  listCategories,
  listProducts,
  softDeleteProduct,
  upsertProduct,
} from "@/services/catalog.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin("products.read");
    const sp = req.nextUrl.searchParams;
    const format = sp.get("format");

    const data = await listProducts({
      search: sp.get("q") || undefined,
      status: (sp.get("status") as any) || "all",
      page: Number(sp.get("page") || "1"),
      limit: format === "csv" ? 200 : Number(sp.get("limit") || "25"),
      includeCost: true,
    });

    if (format === "csv") {
      const header = "id,sku,name,slug,original_price,sale_price,cost_price,status,total_stock\n";
      const lines = data.items
        .map(
          (p: any) =>
            `${p.id},"${p.sku}","${String(p.name).replace(/"/g, '""')}","${p.slug}",${p.original_price},${p.sale_price ?? ""},${p.cost_price},${p.status},${p.total_stock}`
        )
        .join("\n");
      return new NextResponse(header + lines, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="meh-products-export.csv"',
        },
      });
    }

    const categories = await listCategories(false);
    return NextResponse.json({ ...data, categories });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const ProductUpsertSchema = z.object({
  id: z.number().int().positive().optional(),
  categoryId: z.number().int().positive().nullable().optional(),
  sku: z.string().min(2).max(80),
  name: z.string().min(2).max(200),
  slug: z.string().optional(),
  shortDescription: z.string().max(350).optional(),
  description: z.string().optional(),
  fabricCare: z.string().optional(),
  fitType: z.string().optional(),
  genderSegment: z.enum(["men", "women", "kids", "unisex"]).default("unisex"),
  originalPrice: z.number().positive(),
  salePrice: z.number().positive().nullable().optional(),
  costPrice: z.number().nonnegative().default(0),
  status: z.enum(["draft", "active", "archived"]).default("active"),
  isFeatured: z.boolean().default(false),
  isNewArrival: z.boolean().default(true),
  isBestSeller: z.boolean().default(false),
  isTrending: z.boolean().default(false),
  seoTitle: z.string().optional(),
  seoDescription: z.string().optional(),
  images: z
    .array(
      z.object({
        imageUrl: z.string().min(1),
        altText: z.string().optional(),
        isPrimary: z.boolean().optional(),
      })
    )
    .optional(),
  variants: z
    .array(
      z.object({
        sizeCode: z.string().min(1),
        colorName: z.string().min(1),
        colorHex: z.string().optional(),
        initialStock: z.number().int().nonnegative().default(0),
        priceOverride: z.number().positive().nullable().optional(),
      })
    )
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin("products.write");
    const body = ProductUpsertSchema.parse(await req.json());
    const product = await upsertProduct({ ...body, adminUserId: admin.id });
    return NextResponse.json({ product }, { status: body.id ? 200 : 201 });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const BulkSchema = z.object({
  action: z.enum(["activate", "draft", "archive", "delete", "import_csv"]),
  productIds: z.array(z.number().int().positive()).optional(),
  csvRows: z
    .array(
      z.object({
        sku: z.string().min(2),
        name: z.string().min(2),
        originalPrice: z.number().positive(),
        salePrice: z.number().positive().nullable().optional(),
        costPrice: z.number().nonnegative().optional(),
        status: z.enum(["draft", "active", "archived"]).optional(),
      })
    )
    .optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const body = BulkSchema.parse(await req.json());
    const admin = await requireAdmin(body.action === "delete" ? "products.delete" : "products.write");
    if (body.action === "import_csv" && body.csvRows) {
      let imported = 0;
      for (const r of body.csvRows) {
        await upsertProduct({
          sku: r.sku,
          name: r.name,
          originalPrice: r.originalPrice,
          salePrice: r.salePrice ?? null,
          costPrice: r.costPrice ?? 0,
          status: r.status ?? "active",
          images: [{ imageUrl: "/images/catalog/tee-black.svg", isPrimary: true }],
          adminUserId: admin.id,
        });
        imported += 1;
      }
      return NextResponse.json({ ok: true, count: imported });
    }

    const ids = body.productIds ?? [];
    if (ids.length === 0) {
      return NextResponse.json({ ok: true, count: 0 });
    }
    if (body.action === "delete") {
      for (const pid of ids) {
        await softDeleteProduct(pid, admin.id);
      }
    } else {
      const nextStatus =
        body.action === "activate" ? "active" : body.action === "draft" ? "draft" : "archived";
      await executeSql(
        `UPDATE products SET status = ? WHERE id IN (${ids.map(() => "?").join(",")})`,
        [nextStatus, ...ids]
      );
      await recordAdminAudit({
        adminUserId: admin.id,
        action: `products.bulk_${body.action}`,
        entityType: "products",
        entityId: ids.join(","),
      });
      revalidateStorefrontPaths();
    }
    return NextResponse.json({ ok: true, count: ids.length });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
