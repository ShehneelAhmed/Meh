import { executeSql, queryOne, queryRows, withTransaction } from "@/db/pool";
import { revalidateStorefrontPaths } from "@/lib/cache";
import { AppError } from "@/lib/errors";
import { safeJsonParse, slugify } from "@/lib/format";
import { recordAdminAudit } from "@/services/audit.service";

export interface ProductFilterOptions {
  search?: string;
  categorySlug?: string;
  collectionSlug?: string;
  segment?: "men" | "women" | "kids" | "unisex";
  minPrice?: number;
  maxPrice?: number;
  sizeCode?: string;
  colorSlug?: string;
  featured?: boolean;
  newArrival?: boolean;
  bestSeller?: boolean;
  trending?: boolean;
  status?: "active" | "draft" | "archived" | "all";
  sort?: "newest" | "price_asc" | "price_desc" | "popularity";
  page?: number;
  limit?: number;
  includeCost?: boolean;
}

export async function listProducts(opts: ProductFilterOptions = {}) {
  const page = Math.max(1, opts.page ?? 1);
  const limit = Math.min(60, Math.max(1, opts.limit ?? 12));
  const offset = (page - 1) * limit;

  const clauses: string[] = ["p.deleted_at IS NULL"];
  const params: unknown[] = [];

  if (opts.status && opts.status !== "all") {
    clauses.push("p.status = ?");
    params.push(opts.status);
  } else if (!opts.status) {
    clauses.push("p.status = 'active'");
  }

  if (opts.search) {
    const q = `%${opts.search.trim()}%`;
    clauses.push("(p.name LIKE ? OR p.short_description LIKE ? OR p.description LIKE ? OR p.sku LIKE ?)");
    params.push(q, q, q, q);
  }

  if (opts.categorySlug) {
    clauses.push("cat.slug = ?");
    params.push(opts.categorySlug);
  }

  if (opts.collectionSlug) {
    clauses.push(
      "EXISTS (SELECT 1 FROM collection_products cp INNER JOIN collections col ON col.id = cp.collection_id WHERE cp.product_id = p.id AND col.slug = ?)"
    );
    params.push(opts.collectionSlug);
  }

  if (opts.segment) {
    if (opts.segment === "men" || opts.segment === "women") {
      clauses.push("p.gender_segment IN (?, 'unisex')");
      params.push(opts.segment);
    } else {
      clauses.push("p.gender_segment = ?");
      params.push(opts.segment);
    }
  }

  if (opts.minPrice != null) {
    clauses.push("COALESCE(p.sale_price, p.original_price) >= ?");
    params.push(opts.minPrice);
  }
  if (opts.maxPrice != null) {
    clauses.push("COALESCE(p.sale_price, p.original_price) <= ?");
    params.push(opts.maxPrice);
  }
  if (opts.sizeCode) {
    clauses.push(
      "EXISTS (SELECT 1 FROM product_variants pv2 INNER JOIN sizes s2 ON s2.id = pv2.size_id LEFT JOIN inventory inv2 ON inv2.variant_id = pv2.id WHERE pv2.product_id = p.id AND pv2.is_active = 1 AND s2.code = ? AND COALESCE(inv2.quantity_available, 0) > 0)"
    );
    params.push(opts.sizeCode);
  }
  if (opts.colorSlug) {
    clauses.push(
      "EXISTS (SELECT 1 FROM product_variants pv3 INNER JOIN colors c3 ON c3.id = pv3.color_id WHERE pv3.product_id = p.id AND pv3.is_active = 1 AND c3.slug = ?)"
    );
    params.push(opts.colorSlug);
  }
  if (opts.featured) clauses.push("p.is_featured = 1");
  if (opts.newArrival) clauses.push("p.is_new_arrival = 1");
  if (opts.bestSeller) clauses.push("p.is_best_seller = 1");
  if (opts.trending) clauses.push("p.is_trending = 1");

  const whereSql = clauses.join(" AND ");

  let orderSql = "p.created_at DESC, p.id DESC";
  if (opts.sort === "price_asc") {
    orderSql = "COALESCE(p.sale_price, p.original_price) ASC, p.id DESC";
  } else if (opts.sort === "price_desc") {
    orderSql = "COALESCE(p.sale_price, p.original_price) DESC, p.id DESC";
  } else if (opts.sort === "popularity") {
    orderSql = "p.sales_count DESC, p.is_best_seller DESC, p.id DESC";
  }

  const countRow = await queryOne<{ total: number }>(
    `SELECT COUNT(*) AS total
     FROM products p
     LEFT JOIN categories cat ON cat.id = p.category_id
     WHERE ${whereSql}`,
    params
  );
  const total = Number(countRow?.total ?? 0);

  const rows = await queryRows<any>(
    `SELECT
       p.id, p.category_id, p.sku, p.name, p.slug, p.short_description, p.fit_type,
       p.gender_segment, p.original_price, p.sale_price,
       ${opts.includeCost ? "p.cost_price," : ""}
       p.status, p.is_featured, p.is_new_arrival, p.is_best_seller, p.is_trending,
       p.sales_count, p.rating_avg, p.rating_count, p.created_at,
       cat.name AS category_name, cat.slug AS category_slug,
       (SELECT image_url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS primary_image,
       (SELECT COALESCE(SUM(inv.quantity_available), 0)
        FROM product_variants pv
        LEFT JOIN inventory inv ON inv.variant_id = pv.id
        WHERE pv.product_id = p.id AND pv.is_active = 1) AS total_stock
     FROM products p
     LEFT JOIN categories cat ON cat.id = p.category_id
     WHERE ${whereSql}
     ORDER BY ${orderSql}
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  // Attach color swatches & sizes concisely
  const productIds = rows.map((r) => r.id);
  const variantsByProduct = new Map<number, any[]>();
  if (productIds.length > 0) {
    const vRows = await queryRows<any>(
      `SELECT pv.id, pv.product_id, pv.variant_sku, pv.price_override,
              s.code AS size_code, s.label AS size_label,
              c.id AS color_id, c.name AS color_name, c.slug AS color_slug, c.hex_code,
              COALESCE(i.quantity_available, 0) AS quantity_available
       FROM product_variants pv
       INNER JOIN sizes s ON s.id = pv.size_id
       INNER JOIN colors c ON c.id = pv.color_id
       LEFT JOIN inventory i ON i.variant_id = pv.id
       WHERE pv.product_id IN (${productIds.map(() => "?").join(",")}) AND pv.is_active = 1
       ORDER BY s.sort_order ASC, c.name ASC`,
      productIds
    );
    for (const v of vRows) {
      const arr = variantsByProduct.get(v.product_id) ?? [];
      arr.push(v);
      variantsByProduct.set(v.product_id, arr);
    }
  }

  return {
    items: rows.map((r) => ({
      ...r,
      variants: variantsByProduct.get(r.id) ?? [],
    })),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export async function getProductBySlug(slug: string, includeCost = false) {
  const row = await queryOne<any>(
    `SELECT p.*, cat.name AS category_name, cat.slug AS category_slug
     FROM products p
     LEFT JOIN categories cat ON cat.id = p.category_id
     WHERE p.slug = ? AND p.deleted_at IS NULL
     LIMIT 1`,
    [slug]
  );
  if (!row) return null;
  if (!includeCost) {
    delete row.cost_price;
  }

  const images = await queryRows<any>(
    "SELECT * FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, sort_order ASC, id ASC",
    [row.id]
  );

  const variants = await queryRows<any>(
    `SELECT pv.*, s.code AS size_code, s.label AS size_label,
            c.name AS color_name, c.slug AS color_slug, c.hex_code,
            COALESCE(i.quantity_available, 0) AS quantity_available,
            COALESCE(i.quantity_reserved, 0) AS quantity_reserved
     FROM product_variants pv
     INNER JOIN sizes s ON s.id = pv.size_id
     INNER JOIN colors c ON c.id = pv.color_id
     LEFT JOIN inventory i ON i.variant_id = pv.id
     WHERE pv.product_id = ? AND pv.is_active = 1
     ORDER BY s.sort_order ASC, c.name ASC`,
    [row.id]
  );

  const reviews = await queryRows<any>(
    `SELECT id, reviewer_name, rating, title, comment, is_verified_purchase, created_at
     FROM reviews
     WHERE product_id = ? AND is_approved = 1
     ORDER BY created_at DESC
     LIMIT 20`,
    [row.id]
  );

  const related = await listProducts({
    categorySlug: row.category_slug ?? undefined,
    limit: 5,
    status: "active",
  });

  return {
    ...row,
    specifications: safeJsonParse(row.specifications_json, {}),
    images,
    variants,
    reviews,
    relatedProducts: related.items.filter((p) => p.id !== row.id).slice(0, 4),
  };
}

export async function listCategories(onlyVisible = true) {
  return queryRows<any>(
    `SELECT c.*,
       (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.deleted_at IS NULL AND p.status = 'active') AS product_count
     FROM categories c
     WHERE c.deleted_at IS NULL ${onlyVisible ? "AND c.is_visible = 1" : ""}
     ORDER BY c.sort_order ASC, c.name ASC`
  );
}

export async function listCollections(onlyVisible = true) {
  return queryRows<any>(
    `SELECT col.*,
       (SELECT COUNT(*) FROM collection_products cp INNER JOIN products p ON p.id = cp.product_id WHERE cp.collection_id = col.id AND p.deleted_at IS NULL AND p.status = 'active') AS product_count
     FROM collections col
     ${onlyVisible ? "WHERE col.is_visible = 1" : ""}
     ORDER BY col.sort_order ASC, col.name ASC`
  );
}

export async function listFilterMetadata() {
  const [sizes, colors, categories] = await Promise.all([
    queryRows<any>("SELECT * FROM sizes ORDER BY sort_order ASC"),
    queryRows<any>("SELECT * FROM colors ORDER BY name ASC"),
    listCategories(true),
  ]);
  return { sizes, colors, categories };
}

export interface UpsertProductInput {
  id?: number;
  categoryId?: number | null;
  sku: string;
  name: string;
  slug?: string;
  shortDescription?: string;
  description?: string;
  fabricCare?: string;
  fitType?: string;
  genderSegment?: "men" | "women" | "kids" | "unisex";
  originalPrice: number;
  salePrice?: number | null;
  costPrice?: number;
  status?: "draft" | "active" | "archived";
  isFeatured?: boolean;
  isNewArrival?: boolean;
  isBestSeller?: boolean;
  isTrending?: boolean;
  specifications?: Record<string, unknown>;
  seoTitle?: string;
  seoDescription?: string;
  images?: Array<{ imageUrl: string; altText?: string; isPrimary?: boolean }>;
  variants?: Array<{
    sizeCode: string;
    colorName: string;
    colorHex?: string;
    initialStock?: number;
    priceOverride?: number | null;
  }>;
  adminUserId: number;
}

export async function upsertProduct(input: UpsertProductInput) {
  const finalSlug = input.slug?.trim() || slugify(input.name);
  if (!finalSlug) throw new AppError("Valid product name/slug is required", 400, "INVALID_SLUG");

  const productId = await withTransaction(async (conn) => {
    let pid = input.id;
    if (pid) {
      await conn.execute(
        `UPDATE products
         SET category_id = ?, sku = ?, name = ?, slug = ?, short_description = ?,
             description = ?, fabric_care = ?, fit_type = ?, gender_segment = ?,
             original_price = ?, sale_price = ?, cost_price = ?, status = ?,
             is_featured = ?, is_new_arrival = ?, is_best_seller = ?, is_trending = ?,
             specifications_json = ?, seo_title = ?, seo_description = ?
         WHERE id = ? AND deleted_at IS NULL`,
        [
          input.categoryId ?? null,
          input.sku.trim(),
          input.name.trim(),
          finalSlug,
          input.shortDescription ?? null,
          input.description ?? null,
          input.fabricCare ?? null,
          input.fitType ?? null,
          input.genderSegment ?? "unisex",
          input.originalPrice,
          input.salePrice ?? null,
          input.costPrice ?? 0,
          input.status ?? "active",
          input.isFeatured ? 1 : 0,
          input.isNewArrival ? 1 : 0,
          input.isBestSeller ? 1 : 0,
          input.isTrending ? 1 : 0,
          JSON.stringify(input.specifications ?? {}),
          input.seoTitle ?? `${input.name} | meh.`,
          input.seoDescription ?? input.shortDescription ?? null,
          pid,
        ]
      );
    } else {
      const res = await executeSql(
        `INSERT INTO products (
          category_id, sku, name, slug, short_description, description, fabric_care, fit_type,
          gender_segment, original_price, sale_price, cost_price, status,
          is_featured, is_new_arrival, is_best_seller, is_trending,
          specifications_json, seo_title, seo_description
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.categoryId ?? null,
          input.sku.trim(),
          input.name.trim(),
          finalSlug,
          input.shortDescription ?? null,
          input.description ?? null,
          input.fabricCare ?? null,
          input.fitType ?? null,
          input.genderSegment ?? "unisex",
          input.originalPrice,
          input.salePrice ?? null,
          input.costPrice ?? 0,
          input.status ?? "active",
          input.isFeatured ? 1 : 0,
          input.isNewArrival ? 1 : 0,
          input.isBestSeller ? 1 : 0,
          input.isTrending ? 1 : 0,
          JSON.stringify(input.specifications ?? {}),
          input.seoTitle ?? `${input.name} | meh.`,
          input.seoDescription ?? input.shortDescription ?? null,
        ],
        conn
      );
      pid = res.insertId;
    }

    if (input.images && input.images.length > 0) {
      await conn.execute("DELETE FROM product_images WHERE product_id = ?", [pid]);
      for (let i = 0; i < input.images.length; i++) {
        const img = input.images[i];
        await conn.execute(
          `INSERT INTO product_images (product_id, image_url, alt_text, is_primary, sort_order)
           VALUES (?, ?, ?, ?, ?)`,
          [pid, img.imageUrl, img.altText ?? input.name, img.isPrimary || i === 0 ? 1 : 0, i]
        );
      }
    }

    if (input.variants && input.variants.length > 0) {
      for (const v of input.variants) {
        const sCode = v.sizeCode.trim().toUpperCase();
        await conn.execute(
          `INSERT INTO sizes (code, label, sort_order) VALUES (?, ?, 50)
           ON DUPLICATE KEY UPDATE code = VALUES(code)`,
          [sCode, sCode]
        );
        const [[sizeRow]] = await conn.query<any[]>(
          "SELECT id FROM sizes WHERE code = ? LIMIT 1",
          [sCode]
        );

        const cName = v.colorName.trim();
        const cSlug = slugify(cName);
        await conn.execute(
          `INSERT INTO colors (name, slug, hex_code) VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE name = VALUES(name)`,
          [cName, cSlug, v.colorHex ?? "#111111"]
        );
        const [[colorRow]] = await conn.query<any[]>(
          "SELECT id FROM colors WHERE slug = ? LIMIT 1",
          [cSlug]
        );

        const variantSku = `${input.sku.trim()}-${cSlug.slice(0, 3).toUpperCase()}-${sCode}`;
        await conn.execute(
          `INSERT INTO product_variants (product_id, size_id, color_id, variant_sku, price_override, is_active)
           VALUES (?, ?, ?, ?, ?, 1)
           ON DUPLICATE KEY UPDATE price_override = VALUES(price_override), is_active = 1`,
          [pid, sizeRow.id, colorRow.id, variantSku, v.priceOverride ?? null]
        );

        const [[varRow]] = await conn.query<any[]>(
          "SELECT id FROM product_variants WHERE product_id = ? AND size_id = ? AND color_id = ? LIMIT 1",
          [pid, sizeRow.id, colorRow.id]
        );
        const [[invRow]] = await conn.query<any[]>(
          "SELECT id FROM inventory WHERE variant_id = ? LIMIT 1",
          [varRow.id]
        );
        if (!invRow) {
          const initial = Math.max(0, Math.floor(v.initialStock ?? 0));
          await conn.execute(
            "INSERT INTO inventory (variant_id, quantity_available, quantity_reserved, low_stock_threshold) VALUES (?, ?, 0, 10)",
            [varRow.id, initial]
          );
          if (initial > 0) {
            await conn.execute(
              `INSERT INTO inventory_logs (variant_id, change_type, quantity_delta, quantity_before, quantity_after, reference_type, reference_id, reason, actor_user_id)
               VALUES (?, 'add', ?, 0, ?, 'product_create', ?, 'Initial variant stock', ?)`,
              [varRow.id, initial, initial, String(pid), input.adminUserId]
            );
          }
        }
      }
    }

    return pid;
  });

  await recordAdminAudit({
    adminUserId: input.adminUserId,
    action: input.id ? "product.update" : "product.create",
    entityType: "products",
    entityId: productId,
    details: { sku: input.sku, name: input.name },
  });

  revalidateStorefrontPaths([`/product/${finalSlug}`]);
  return getProductBySlug(finalSlug, true);
}

export async function softDeleteProduct(productId: number, adminUserId: number) {
  await executeSql(
    "UPDATE products SET deleted_at = NOW(), status = 'archived' WHERE id = ?",
    [productId]
  );
  await recordAdminAudit({
    adminUserId,
    action: "product.delete",
    entityType: "products",
    entityId: productId,
  });
  revalidateStorefrontPaths();
}
