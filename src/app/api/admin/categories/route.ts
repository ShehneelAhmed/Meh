import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { revalidateStorefrontPaths } from "@/lib/cache";
import { apiErrorResponse } from "@/lib/errors";
import { slugify } from "@/lib/format";
import { recordAdminAudit } from "@/services/audit.service";
import { listCategories, listCollections } from "@/services/catalog.service";

export async function GET() {
  try {
    await requireAdmin("products.read");
    const [categories, collections] = await Promise.all([
      listCategories(false),
      listCollections(false),
    ]);
    return NextResponse.json({ categories, collections });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const CategorySchema = z.object({
  kind: z.enum(["category", "collection"]).default("category"),
  id: z.number().int().positive().optional(),
  name: z.string().min(2).max(120),
  slug: z.string().optional(),
  subtitle: z.string().optional(),
  description: z.string().optional(),
  imageUrl: z.string().optional(),
  audience: z.enum(["all", "men", "women", "kids", "unisex"]).default("all"),
  isVisible: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  sortOrder: z.number().int().default(0),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin("categories.write");
    const body = CategorySchema.parse(await req.json());
    const finalSlug = body.slug?.trim() || slugify(body.name);

    if (body.kind === "collection") {
      if (body.id) {
        await executeSql(
          `UPDATE collections SET name = ?, slug = ?, subtitle = ?, description = ?, image_url = ?, is_featured = ?, is_visible = ?, sort_order = ?
           WHERE id = ?`,
          [
            body.name,
            finalSlug,
            body.subtitle ?? null,
            body.description ?? null,
            body.imageUrl ?? null,
            body.isFeatured ? 1 : 0,
            body.isVisible ? 1 : 0,
            body.sortOrder,
            body.id,
          ]
        );
      } else {
        await executeSql(
          `INSERT INTO collections (name, slug, subtitle, description, image_url, is_featured, is_visible, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            body.name,
            finalSlug,
            body.subtitle ?? null,
            body.description ?? null,
            body.imageUrl ?? null,
            body.isFeatured ? 1 : 0,
            body.isVisible ? 1 : 0,
            body.sortOrder,
          ]
        );
      }
    } else if (body.id) {
      await executeSql(
        `UPDATE categories SET name = ?, slug = ?, description = ?, image_url = ?, audience = ?, is_visible = ?, sort_order = ?
         WHERE id = ?`,
        [
          body.name,
          finalSlug,
          body.description ?? null,
          body.imageUrl ?? null,
          body.audience,
          body.isVisible ? 1 : 0,
          body.sortOrder,
          body.id,
        ]
      );
    } else {
      await executeSql(
        `INSERT INTO categories (name, slug, description, image_url, audience, is_visible, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          body.name,
          finalSlug,
          body.description ?? null,
          body.imageUrl ?? null,
          body.audience,
          body.isVisible ? 1 : 0,
          body.sortOrder,
        ]
      );
    }

    await recordAdminAudit({
      adminUserId: admin.id,
      action: `${body.kind}.upsert`,
      entityType: body.kind === "collection" ? "collections" : "categories",
      entityId: finalSlug,
    });
    revalidateStorefrontPaths();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const admin = await requireAdmin("categories.write");
    const id = Number(req.nextUrl.searchParams.get("id"));
    const kind = req.nextUrl.searchParams.get("kind") || "category";
    if (id) {
      if (kind === "collection") {
        await executeSql("DELETE FROM collections WHERE id = ?", [id]);
      } else {
        await executeSql("UPDATE categories SET deleted_at = NOW(), is_visible = 0 WHERE id = ?", [
          id,
        ]);
      }
      await recordAdminAudit({
        adminUserId: admin.id,
        action: `${kind}.delete`,
        entityType: kind,
        entityId: id,
      });
      revalidateStorefrontPaths();
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
