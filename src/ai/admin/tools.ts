import crypto from "node:crypto";
import { FunctionDeclaration, Type } from "@google/genai";
import { z } from "zod";
import { executeSql, queryOne, queryRows } from "@/db/pool";
import { AuthenticatedUser, hasPermission } from "@/lib/auth";
import { revalidateStorefrontPaths } from "@/lib/cache";
import { slugify } from "@/lib/format";
import { getBusinessAnalytics } from "@/services/analytics.service";
import { recordAdminAudit } from "@/services/audit.service";
import {
  listCategories,
  listProducts,
  softDeleteProduct,
  upsertProduct,
} from "@/services/catalog.service";
import { createDiscountOrCoupon, listDiscountsWithStats } from "@/services/discount.service";
import {
  adjustVariantStock,
  getInventoryValuation,
  listInventoryItems,
} from "@/services/inventory.service";
import { getOrderByNumber, listOrders, updateOrderStatus } from "@/services/order.service";
import {
  setThemeColorsOrMode,
  updateSiteConfig,
  upsertHomepageSection,
} from "@/services/settings.service";

export interface AdminToolDef {
  name: string;
  requiredPermission: string;
  requiresConfirmation?: (args: Record<string, any>) => boolean;
  describePreview?: (args: Record<string, any>) => string;
  schema: z.ZodTypeAny;
  declaration: FunctionDeclaration;
  execute: (args: any, admin: AuthenticatedUser) => Promise<Record<string, unknown>>;
}

export const ADMIN_TOOL_DEFS: AdminToolDef[] = [
  {
    name: "search_products",
    requiredPermission: "products.read",
    schema: z.object({
      query: z.string().optional(),
      categorySlug: z.string().optional(),
      status: z.enum(["active", "draft", "archived", "all"]).optional(),
      limit: z.number().int().min(1).max(25).optional(),
    }),
    declaration: {
      name: "search_products",
      description: "Search products in the MySQL catalog by name, SKU, category, or status.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING, description: "Search keyword or SKU" },
          categorySlug: { type: Type.STRING, description: "Category slug filter" },
          status: { type: Type.STRING, description: "active, draft, archived, or all" },
          limit: { type: Type.INTEGER, description: "Max results (1-25)" },
        },
      },
    },
    execute: async (args) => {
      const res = await listProducts({
        search: args.query,
        categorySlug: args.categorySlug,
        status: args.status ?? "all",
        limit: args.limit ?? 10,
        includeCost: true,
      });
      return {
        total: res.total,
        products: res.items.map((p: any) => ({
          id: p.id,
          sku: p.sku,
          name: p.name,
          slug: p.slug,
          category: p.category_name,
          originalPrice: p.original_price,
          salePrice: p.sale_price,
          status: p.status,
          totalStock: p.total_stock,
          variants: p.variants.map((v: any) => ({
            variantId: v.id,
            variantSku: v.variant_sku,
            color: v.color_name,
            size: v.size_code,
            stock: v.quantity_available,
          })),
        })),
      };
    },
  },
  {
    name: "create_product",
    requiredPermission: "products.write",
    schema: z.object({
      sku: z.string().min(2),
      name: z.string().min(2),
      categorySlug: z.string().optional(),
      originalPrice: z.number().positive(),
      salePrice: z.number().positive().nullable().optional(),
      costPrice: z.number().nonnegative().optional(),
      shortDescription: z.string().optional(),
      description: z.string().optional(),
      genderSegment: z.enum(["men", "women", "kids", "unisex"]).optional(),
      isNewArrival: z.boolean().optional(),
      isFeatured: z.boolean().optional(),
      variants: z
        .array(
          z.object({
            sizeCode: z.string(),
            colorName: z.string(),
            initialStock: z.number().int().nonnegative().optional(),
          })
        )
        .optional(),
    }),
    declaration: {
      name: "create_product",
      description: "Create a new product in MySQL with optional variants and initial stock.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          sku: { type: Type.STRING },
          name: { type: Type.STRING },
          categorySlug: { type: Type.STRING },
          originalPrice: { type: Type.NUMBER },
          salePrice: { type: Type.NUMBER },
          costPrice: { type: Type.NUMBER },
          shortDescription: { type: Type.STRING },
          description: { type: Type.STRING },
          genderSegment: { type: Type.STRING },
          isNewArrival: { type: Type.BOOLEAN },
          isFeatured: { type: Type.BOOLEAN },
          variants: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                sizeCode: { type: Type.STRING },
                colorName: { type: Type.STRING },
                initialStock: { type: Type.INTEGER },
              },
              required: ["sizeCode", "colorName"],
            },
          },
        },
        required: ["sku", "name", "originalPrice"],
      },
    },
    execute: async (args, admin) => {
      let categoryId: number | null = null;
      if (args.categorySlug) {
        const cat = await queryOne<{ id: number }>(
          "SELECT id FROM categories WHERE slug = ? OR LOWER(name) = LOWER(?) LIMIT 1",
          [args.categorySlug, args.categorySlug]
        );
        categoryId = cat?.id ?? null;
      }
      const created = await upsertProduct({
        categoryId,
        sku: args.sku,
        name: args.name,
        originalPrice: args.originalPrice,
        salePrice: args.salePrice ?? null,
        costPrice: args.costPrice ?? 0,
        shortDescription: args.shortDescription,
        description: args.description,
        genderSegment: args.genderSegment ?? "unisex",
        isNewArrival: args.isNewArrival ?? true,
        isFeatured: args.isFeatured ?? false,
        variants: args.variants,
        images: [{ imageUrl: "/images/catalog/tee-black.svg", isPrimary: true }],
        adminUserId: admin.id,
      });
      return { created: true, product: created };
    },
  },
  {
    name: "update_product_price",
    requiredPermission: "products.write",
    schema: z.object({
      productId: z.number().int().positive().optional(),
      productQuery: z.string().optional(),
      originalPrice: z.number().positive().optional(),
      salePrice: z.number().positive().nullable().optional(),
    }),
    declaration: {
      name: "update_product_price",
      description: "Update the original price or sale price of an exact product.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          productId: { type: Type.INTEGER },
          productQuery: { type: Type.STRING, description: "Product name or SKU if ID is unknown" },
          originalPrice: { type: Type.NUMBER },
          salePrice: { type: Type.NUMBER },
        },
      },
    },
    execute: async (args, admin) => {
      let product: any = null;
      if (args.productId) {
        product = await queryOne(
          "SELECT id, name, sku, original_price, sale_price FROM products WHERE id = ? AND deleted_at IS NULL",
          [args.productId]
        );
      } else if (args.productQuery) {
        const matches = await queryRows<any>(
          "SELECT id, name, sku, original_price, sale_price FROM products WHERE deleted_at IS NULL AND (name LIKE ? OR sku LIKE ?) LIMIT 5",
          [`%${args.productQuery}%`, `%${args.productQuery}%`]
        );
        if (matches.length > 1) {
          return {
            ambiguous: true,
            message: "Multiple matching products found. Please specify productId.",
            matches,
          };
        }
        product = matches[0] ?? null;
      }
      if (!product) return { error: "Product not found" };

      await executeSql(
        `UPDATE products
         SET original_price = COALESCE(?, original_price),
             sale_price = ?
         WHERE id = ?`,
        [
          args.originalPrice ?? null,
          args.salePrice === undefined ? product.sale_price : args.salePrice,
          product.id,
        ]
      );
      await recordAdminAudit({
        adminUserId: admin.id,
        action: "ai.update_product_price",
        entityType: "products",
        entityId: product.id,
        details: {
          previousOriginal: product.original_price,
          newOriginal: args.originalPrice ?? product.original_price,
          newSale: args.salePrice,
        },
      });
      revalidateStorefrontPaths();
      const updated = await queryOne(
        "SELECT id, name, sku, original_price, sale_price FROM products WHERE id = ?",
        [product.id]
      );
      return { updated: true, product: updated };
    },
  },
  {
    name: "update_product_details",
    requiredPermission: "products.write",
    schema: z.object({
      productId: z.number().int().positive(),
      description: z.string().optional(),
      status: z.enum(["active", "draft", "archived"]).optional(),
      isFeatured: z.boolean().optional(),
      isNewArrival: z.boolean().optional(),
    }),
    declaration: {
      name: "update_product_details",
      description: "Update product description, status (active/draft/archived), or featured/new arrival flags.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          productId: { type: Type.INTEGER },
          description: { type: Type.STRING },
          status: { type: Type.STRING },
          isFeatured: { type: Type.BOOLEAN },
          isNewArrival: { type: Type.BOOLEAN },
        },
        required: ["productId"],
      },
    },
    execute: async (args, admin) => {
      await executeSql(
        `UPDATE products
         SET description = COALESCE(?, description),
             status = COALESCE(?, status),
             is_featured = COALESCE(?, is_featured),
             is_new_arrival = COALESCE(?, is_new_arrival)
         WHERE id = ? AND deleted_at IS NULL`,
        [
          args.description ?? null,
          args.status ?? null,
          args.isFeatured !== undefined ? (args.isFeatured ? 1 : 0) : null,
          args.isNewArrival !== undefined ? (args.isNewArrival ? 1 : 0) : null,
          args.productId,
        ]
      );
      await recordAdminAudit({
        adminUserId: admin.id,
        action: "ai.update_product_details",
        entityType: "products",
        entityId: args.productId,
        details: args,
      });
      revalidateStorefrontPaths();
      return { updated: true, productId: args.productId };
    },
  },
  {
    name: "delete_product",
    requiredPermission: "products.delete",
    requiresConfirmation: () => true,
    describePreview: (args) => `Archive/soft-delete product #${args.productId} (${args.productName || "selected product"})`,
    schema: z.object({
      productId: z.number().int().positive(),
      productName: z.string().optional(),
    }),
    declaration: {
      name: "delete_product",
      description: "Soft-delete / archive a product from the catalog. Requires admin confirmation.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          productId: { type: Type.INTEGER },
          productName: { type: Type.STRING },
        },
        required: ["productId"],
      },
    },
    execute: async (args, admin) => {
      await softDeleteProduct(args.productId, admin.id);
      return { deleted: true, productId: args.productId };
    },
  },
  {
    name: "create_category",
    requiredPermission: "categories.write",
    schema: z.object({
      name: z.string().min(2),
      description: z.string().optional(),
      audience: z.enum(["all", "men", "women", "kids", "unisex"]).optional(),
    }),
    declaration: {
      name: "create_category",
      description: "Create a new product category in the database.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          description: { type: Type.STRING },
          audience: { type: Type.STRING },
        },
        required: ["name"],
      },
    },
    execute: async (args, admin) => {
      const slug = slugify(args.name);
      const res = await executeSql(
        `INSERT INTO categories (name, slug, description, audience, is_visible)
         VALUES (?, ?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description)`,
        [args.name.trim(), slug, args.description ?? null, args.audience ?? "all"]
      );
      await recordAdminAudit({
        adminUserId: admin.id,
        action: "ai.create_category",
        entityType: "categories",
        entityId: res.insertId || slug,
        details: args,
      });
      revalidateStorefrontPaths();
      return { created: true, name: args.name, slug };
    },
  },
  {
    name: "search_inventory",
    requiredPermission: "inventory.read",
    schema: z.object({
      query: z.string().optional(),
      lowStockOnly: z.boolean().optional(),
      outOfStockOnly: z.boolean().optional(),
      threshold: z.number().int().positive().optional(),
    }),
    declaration: {
      name: "search_inventory",
      description:
        "Search inventory variants by product name, SKU, color, or find low-stock / out-of-stock products.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING },
          lowStockOnly: { type: Type.BOOLEAN },
          outOfStockOnly: { type: Type.BOOLEAN },
          threshold: { type: Type.INTEGER, description: "Optional custom low stock threshold (e.g. 10)" },
        },
      },
    },
    execute: async (args) => {
      const items = await listInventoryItems({
        search: args.query,
        lowStockOnly: args.lowStockOnly,
        outOfStockOnly: args.outOfStockOnly,
        thresholdOverride: args.threshold,
      });
      return { count: items.length, items: items.slice(0, 40) };
    },
  },
  {
    name: "adjust_inventory",
    requiredPermission: "inventory.write",
    requiresConfirmation: (args) => Number(args.quantity) >= 100 || args.mode === "set",
    describePreview: (args) =>
      `${args.mode.toUpperCase()} stock (${args.quantity} units) on variant #${args.variantId || args.productQuery}`,
    schema: z.object({
      variantId: z.number().int().positive().optional(),
      productQuery: z.string().optional(),
      colorName: z.string().optional(),
      sizeCode: z.string().optional(),
      mode: z.enum(["add", "remove", "set"]),
      quantity: z.number().int().nonnegative(),
      reason: z.string().optional(),
    }),
    declaration: {
      name: "adjust_inventory",
      description:
        "Add, remove, or set inventory stock for an exact product variant. Pass variantId if known, or productQuery + colorName + sizeCode.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          variantId: { type: Type.INTEGER },
          productQuery: { type: Type.STRING, description: "Product name e.g. T-shirt or jeans" },
          colorName: { type: Type.STRING, description: "Color name e.g. Black or Blue" },
          sizeCode: { type: Type.STRING, description: "Size code e.g. S, M, L, XL" },
          mode: { type: Type.STRING, description: "add, remove, or set" },
          quantity: { type: Type.INTEGER },
          reason: { type: Type.STRING },
        },
        required: ["mode", "quantity"],
      },
    },
    execute: async (args, admin) => {
      let targetVariantId = args.variantId;
      let variantInfo: any = null;

      if (!targetVariantId) {
        const clauses = ["p.deleted_at IS NULL", "pv.is_active = 1"];
        const params: unknown[] = [];
        if (args.productQuery) {
          clauses.push("(p.name LIKE ? OR p.sku LIKE ? OR pv.variant_sku LIKE ?)");
          const q = `%${args.productQuery}%`;
          params.push(q, q, q);
        }
        if (args.colorName) {
          clauses.push("LOWER(c.name) LIKE LOWER(?)");
          params.push(`%${args.colorName}%`);
        }
        if (args.sizeCode) {
          clauses.push("UPPER(s.code) = UPPER(?)");
          params.push(args.sizeCode.trim());
        }
        const candidates = await queryRows<any>(
          `SELECT pv.id AS variant_id, pv.variant_sku, p.name AS product_name,
                  c.name AS color_name, s.code AS size_code,
                  COALESCE(i.quantity_available, 0) AS quantity_available
           FROM product_variants pv
           INNER JOIN products p ON p.id = pv.product_id
           INNER JOIN colors c ON c.id = pv.color_id
           INNER JOIN sizes s ON s.id = pv.size_id
           LEFT JOIN inventory i ON i.variant_id = pv.id
           WHERE ${clauses.join(" AND ")}
           LIMIT 10`,
          params
        );
        if (candidates.length === 0) {
          return { error: "No matching product variant found for the given criteria." };
        }
        if (candidates.length > 1) {
          return {
            ambiguous: true,
            message:
              "Multiple matching variants found. Ask the administrator to clarify which exact variantId to update.",
            candidates,
          };
        }
        targetVariantId = candidates[0].variant_id;
        variantInfo = candidates[0];
      }

      const result = await adjustVariantStock({
        variantId: targetVariantId!,
        mode: args.mode,
        quantity: args.quantity,
        reason: args.reason || "Admin AI Assistant stock update",
        referenceType: "ai_agent",
        actorUserId: admin.id,
      });

      await recordAdminAudit({
        adminUserId: admin.id,
        action: `ai.inventory_${args.mode}`,
        entityType: "inventory",
        entityId: targetVariantId,
        details: result,
      });

      return {
        updated: true,
        variant: variantInfo,
        ...result,
      };
    },
  },
  {
    name: "get_inventory_report",
    requiredPermission: "inventory.read",
    schema: z.object({}),
    declaration: {
      name: "get_inventory_report",
      description: "Get complete inventory valuation, total units, low-stock and out-of-stock summary.",
      parameters: { type: Type.OBJECT, properties: {} },
    },
    execute: async () => {
      const valuation = await getInventoryValuation();
      return { valuation };
    },
  },
  {
    name: "search_orders",
    requiredPermission: "orders.read",
    schema: z.object({
      status: z.string().optional(),
      search: z.string().optional(),
      limit: z.number().int().min(1).max(50).optional(),
    }),
    declaration: {
      name: "search_orders",
      description: "Find orders by status (e.g. pending, confirmed, shipped) or search by order number/customer.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          status: { type: Type.STRING },
          search: { type: Type.STRING },
          limit: { type: Type.INTEGER },
        },
      },
    },
    execute: async (args) => {
      const orders = await listOrders({
        status: args.status,
        search: args.search,
        limit: args.limit ?? 20,
      });
      return { count: orders.length, orders };
    },
  },
  {
    name: "get_order_details",
    requiredPermission: "orders.read",
    schema: z.object({ orderNumber: z.string() }),
    declaration: {
      name: "get_order_details",
      description: "Retrieve full line items, payment status, and shipping tracking for an order number.",
      parameters: {
        type: Type.OBJECT,
        properties: { orderNumber: { type: Type.STRING } },
        required: ["orderNumber"],
      },
    },
    execute: async (args) => {
      const order = await getOrderByNumber(args.orderNumber);
      if (!order) return { error: "Order not found" };
      return { order };
    },
  },
  {
    name: "update_order_status",
    requiredPermission: "orders.write",
    requiresConfirmation: (args) => args.newStatus === "cancelled" || args.newStatus === "returned",
    describePreview: (args) =>
      `Change order #${args.orderNumber || args.orderId} status to ${args.newStatus.toUpperCase()}`,
    schema: z.object({
      orderId: z.number().int().positive().optional(),
      orderNumber: z.string().optional(),
      newStatus: z.enum([
        "pending",
        "confirmed",
        "processing",
        "shipped",
        "delivered",
        "cancelled",
        "returned",
      ]),
      reason: z.string().optional(),
    }),
    declaration: {
      name: "update_order_status",
      description: "Update the status of a customer order. Cancellations require confirmation.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          orderId: { type: Type.INTEGER },
          orderNumber: { type: Type.STRING },
          newStatus: { type: Type.STRING },
          reason: { type: Type.STRING },
        },
        required: ["newStatus"],
      },
    },
    execute: async (args, admin) => {
      let oid = args.orderId;
      if (!oid && args.orderNumber) {
        const o = await queryOne<{ id: number }>(
          "SELECT id FROM orders WHERE order_number = ? LIMIT 1",
          [args.orderNumber]
        );
        oid = o?.id;
      }
      if (!oid) return { error: "Order not found" };
      await updateOrderStatus({
        orderId: oid,
        newStatus: args.newStatus,
        reason: args.reason,
        adminUserId: admin.id,
      });
      return { updated: true, orderId: oid, newStatus: args.newStatus };
    },
  },
  {
    name: "search_customers",
    requiredPermission: "customers.read",
    schema: z.object({
      query: z.string().optional(),
      limit: z.number().int().min(1).max(50).optional(),
    }),
    declaration: {
      name: "search_customers",
      description: "Search customer accounts and retrieve their order counts and spend.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING },
          limit: { type: Type.INTEGER },
        },
      },
    },
    execute: async (args) => {
      const q = args.query ? `%${args.query.trim()}%` : "%";
      const rows = await queryRows(
        `SELECT u.id, u.full_name, u.email, u.phone, u.created_at,
                COUNT(o.id) AS order_count,
                COALESCE(SUM(CASE WHEN o.order_status != 'cancelled' THEN o.grand_total ELSE 0 END), 0) AS total_spent
         FROM users u
         LEFT JOIN orders o ON o.user_id = u.id
         WHERE u.user_type = 'customer' AND u.deleted_at IS NULL
           AND (u.full_name LIKE ? OR u.email LIKE ? OR COALESCE(u.phone, '') LIKE ?)
         GROUP BY u.id
         ORDER BY total_spent DESC
         LIMIT ?`,
        [q, q, q, args.limit ?? 20]
      );
      return { count: rows.length, customers: rows };
    },
  },
  {
    name: "get_business_analytics",
    requiredPermission: "finance.read",
    schema: z.object({
      days: z.number().int().min(1).max(365).optional(),
    }),
    declaration: {
      name: "get_business_analytics",
      description:
        "Retrieve real revenue, net revenue, COGS, gross profit, monthly revenue, today revenue, and best-selling products.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          days: { type: Type.INTEGER, description: "Number of days for time series (default 30)" },
        },
      },
    },
    execute: async (args) => {
      const analytics = await getBusinessAnalytics(args.days ?? 30);
      return analytics as unknown as Record<string, unknown>;
    },
  },
  {
    name: "create_discount_or_coupon",
    requiredPermission: "marketing.write",
    requiresConfirmation: (args) => args.scope === "storewide" && Number(args.value) >= 25,
    describePreview: (args) =>
      `Create ${args.discountType} offer "${args.name}" (${args.value}${args.discountType === "percentage" ? "%" : " PKR"}) ${args.couponCode ? `with coupon ${args.couponCode}` : ""}`,
    schema: z.object({
      name: z.string().min(2),
      discountType: z.enum(["percentage", "fixed", "bogo", "buy_x_get_y", "free_shipping"]),
      scope: z.enum(["storewide", "category", "product", "first_order", "min_cart", "customer"]),
      value: z.number().nonnegative(),
      couponCode: z.string().nullable().optional(),
      categoryQuery: z.string().optional(),
      productQuery: z.string().optional(),
      minPurchaseAmount: z.number().nonnegative().optional(),
      startsAt: z.string().nullable().optional(),
      endsAt: z.string().nullable().optional(),
    }),
    declaration: {
      name: "create_discount_or_coupon",
      description:
        "Create a live discount or coupon code (e.g. SUMMER25 for 25% off, or 20% off all hoodies).",
      parameters: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          discountType: { type: Type.STRING, description: "percentage, fixed, bogo, buy_x_get_y, free_shipping" },
          scope: { type: Type.STRING, description: "storewide, category, product, first_order, min_cart" },
          value: { type: Type.NUMBER },
          couponCode: { type: Type.STRING },
          categoryQuery: { type: Type.STRING, description: "Category name/slug if category-scoped" },
          productQuery: { type: Type.STRING, description: "Product name keyword if product-scoped" },
          minPurchaseAmount: { type: Type.NUMBER },
          startsAt: { type: Type.STRING },
          endsAt: { type: Type.STRING },
        },
        required: ["name", "discountType", "scope", "value"],
      },
    },
    execute: async (args, admin) => {
      const categoryIds: number[] = [];
      const productIds: number[] = [];
      if (args.categoryQuery) {
        const cats = await queryRows<{ id: number }>(
          "SELECT id FROM categories WHERE name LIKE ? OR slug LIKE ?",
          [`%${args.categoryQuery}%`, `%${args.categoryQuery}%`]
        );
        categoryIds.push(...cats.map((c) => c.id));
      }
      if (args.productQuery) {
        const prods = await queryRows<{ id: number }>(
          "SELECT id FROM products WHERE deleted_at IS NULL AND (name LIKE ? OR slug LIKE ?)",
          [`%${args.productQuery}%`, `%${args.productQuery}%`]
        );
        productIds.push(...prods.map((p) => p.id));
      }

      const created = await createDiscountOrCoupon({
        name: args.name,
        discountType: args.discountType,
        scope: args.scope,
        value: args.value,
        couponCode: args.couponCode ?? null,
        minPurchaseAmount: args.minPurchaseAmount ?? 0,
        categoryIds,
        productIds,
        startsAt: args.startsAt ?? null,
        endsAt: args.endsAt ?? null,
        adminUserId: admin.id,
      });
      return { created: true, discount: created };
    },
  },
  {
    name: "toggle_discount",
    requiredPermission: "marketing.write",
    schema: z.object({
      discountId: z.number().int().positive().optional(),
      query: z.string().optional(),
      isActive: z.boolean(),
    }),
    declaration: {
      name: "toggle_discount",
      description: "Enable or disable an existing discount, coupon, or flash sale.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          discountId: { type: Type.INTEGER },
          query: { type: Type.STRING },
          isActive: { type: Type.BOOLEAN },
        },
        required: ["isActive"],
      },
    },
    execute: async (args, admin) => {
      if (args.discountId) {
        await executeSql("UPDATE discounts SET is_active = ? WHERE id = ?", [
          args.isActive ? 1 : 0,
          args.discountId,
        ]);
      } else if (args.query) {
        await executeSql("UPDATE discounts SET is_active = ? WHERE name LIKE ?", [
          args.isActive ? 1 : 0,
          `%${args.query}%`,
        ]);
      }
      await recordAdminAudit({
        adminUserId: admin.id,
        action: "ai.toggle_discount",
        entityType: "discounts",
        entityId: args.discountId || args.query,
        details: args,
      });
      revalidateStorefrontPaths();
      const all = await listDiscountsWithStats();
      return { updated: true, discounts: all.slice(0, 10) };
    },
  },
  {
    name: "update_website_settings",
    requiredPermission: "customize.write",
    requiresConfirmation: (args) => Boolean(args.maintenanceMode !== undefined),
    describePreview: (args) => `Update live website settings: ${JSON.stringify(args)}`,
    schema: z.object({
      brandName: z.string().optional(),
      siteTitle: z.string().optional(),
      announcementText: z.string().optional(),
      announcementEnabled: z.boolean().optional(),
      freeShippingThreshold: z.number().nonnegative().optional(),
      defaultShippingCharge: z.number().nonnegative().optional(),
      maintenanceMode: z.boolean().optional(),
    }),
    declaration: {
      name: "update_website_settings",
      description:
        "Update live website settings such as brand name, announcement bar text, free shipping threshold, or maintenance mode.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          brandName: { type: Type.STRING },
          siteTitle: { type: Type.STRING },
          announcementText: { type: Type.STRING },
          announcementEnabled: { type: Type.BOOLEAN },
          freeShippingThreshold: { type: Type.NUMBER },
          defaultShippingCharge: { type: Type.NUMBER },
          maintenanceMode: { type: Type.BOOLEAN },
        },
      },
    },
    execute: async (args, admin) => {
      const patch: Record<string, any> = {};
      if (args.brandName || args.siteTitle) {
        patch.brand = {
          ...(args.brandName ? { name: args.brandName } : {}),
          ...(args.siteTitle ? { siteTitle: args.siteTitle } : {}),
        };
      }
      if (args.announcementText !== undefined || args.announcementEnabled !== undefined) {
        patch.announcementBar = {
          ...(args.announcementText !== undefined ? { text: args.announcementText } : {}),
          ...(args.announcementEnabled !== undefined ? { enabled: args.announcementEnabled } : {}),
        };
      }
      if (
        args.freeShippingThreshold !== undefined ||
        args.defaultShippingCharge !== undefined ||
        args.maintenanceMode !== undefined
      ) {
        patch.commerce = {
          ...(args.freeShippingThreshold !== undefined
            ? { freeShippingThreshold: args.freeShippingThreshold }
            : {}),
          ...(args.defaultShippingCharge !== undefined
            ? { defaultShippingCharge: args.defaultShippingCharge }
            : {}),
          ...(args.maintenanceMode !== undefined ? { maintenanceMode: args.maintenanceMode } : {}),
        };
      }
      const updated = await updateSiteConfig({
        patch,
        adminUserId: admin.id,
        publishImmediately: true,
      });
      return { published: true, updatedBrand: updated.brand, announcementBar: updated.announcementBar, commerce: updated.commerce };
    },
  },
  {
    name: "update_theme",
    requiredPermission: "customize.write",
    schema: z.object({
      themeMode: z.enum(["light", "dark", "editorial"]).optional(),
      primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      backgroundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    }),
    declaration: {
      name: "update_theme",
      description: "Change the live storefront theme mode (light, dark, editorial) or custom colors.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          themeMode: { type: Type.STRING, description: "light, dark, or editorial" },
          primaryColor: { type: Type.STRING, description: "Hex color e.g. #111111" },
          backgroundColor: { type: Type.STRING, description: "Hex color e.g. #FAF9F6" },
        },
      },
    },
    execute: async (args, admin) => {
      const theme = await setThemeColorsOrMode({
        ...args,
        adminUserId: admin.id,
        publishImmediately: true,
      });
      return { published: true, theme };
    },
  },
  {
    name: "update_homepage_section",
    requiredPermission: "customize.write",
    schema: z.object({
      sectionKey: z.string(),
      heading: z.string().optional(),
      subheading: z.string().optional(),
      buttonLabel: z.string().optional(),
      buttonHref: z.string().optional(),
      isVisible: z.boolean().optional(),
    }),
    declaration: {
      name: "update_homepage_section",
      description:
        "Show, hide, or edit a homepage section (e.g. hero_main, new_arrivals_grid, best_sellers_grid, trending_grid).",
      parameters: {
        type: Type.OBJECT,
        properties: {
          sectionKey: { type: Type.STRING },
          heading: { type: Type.STRING },
          subheading: { type: Type.STRING },
          buttonLabel: { type: Type.STRING },
          buttonHref: { type: Type.STRING },
          isVisible: { type: Type.BOOLEAN },
        },
        required: ["sectionKey"],
      },
    },
    execute: async (args, admin) => {
      const existing = await queryOne<any>(
        "SELECT * FROM homepage_sections WHERE section_key = ? OR section_type = ? LIMIT 1",
        [args.sectionKey, args.sectionKey]
      );
      if (!existing) {
        return { error: `Homepage section '${args.sectionKey}' not found` };
      }
      await upsertHomepageSection({
        id: existing.id,
        sectionKey: existing.section_key,
        sectionType: existing.section_type,
        heading: args.heading ?? existing.heading,
        subheading: args.subheading ?? existing.subheading,
        buttonLabel: args.buttonLabel ?? existing.button_label,
        buttonHref: args.buttonHref ?? existing.button_href,
        isVisible: args.isVisible ?? Boolean(existing.is_visible),
        publishImmediately: true,
        adminUserId: admin.id,
      });
      return { updated: true, sectionKey: existing.section_key, isVisible: args.isVisible ?? Boolean(existing.is_visible) };
    },
  },
  {
    name: "list_categories",
    requiredPermission: "products.read",
    schema: z.object({}),
    declaration: {
      name: "list_categories",
      description: "List all store categories.",
      parameters: { type: Type.OBJECT, properties: {} },
    },
    execute: async () => {
      const categories = await listCategories(false);
      return { categories };
    },
  },
];

export const ADMIN_TOOL_MAP = new Map(ADMIN_TOOL_DEFS.map((t) => [t.name, t]));

export async function runAuthorizedAdminTool(params: {
  toolName: string;
  rawArgs: unknown;
  admin: AuthenticatedUser;
  conversationId: number | null;
  skipConfirmation?: boolean;
}) {
  const tool = ADMIN_TOOL_MAP.get(params.toolName);
  if (!tool) {
    return { status: "error" as const, result: { error: `Unknown tool: ${params.toolName}` } };
  }

  if (!hasPermission(params.admin, tool.requiredPermission)) {
    return {
      status: "error" as const,
      result: {
        error: `Authorization denied: your role lacks '${tool.requiredPermission}' permission.`,
      },
    };
  }

  const parsed = tool.schema.safeParse(params.rawArgs ?? {});
  if (!parsed.success) {
    return {
      status: "error" as const,
      result: {
        error: "Invalid tool arguments",
        details: parsed.error.errors,
      },
    };
  }

  const args = parsed.data;
  const idempotencyKey = crypto
    .createHash("sha256")
    .update(`${params.conversationId ?? "direct"}:${params.toolName}:${JSON.stringify(args)}:${Math.floor(Date.now() / 5000)}`)
    .digest("hex");

  if (!params.skipConfirmation && tool.requiresConfirmation?.(args)) {
    if (!hasPermission(params.admin, "ai.destructive")) {
      return {
        status: "error" as const,
        result: { error: "Your role lacks 'ai.destructive' permission to propose/confirm sensitive operations." },
      };
    }
    const previewSummary = tool.describePreview
      ? tool.describePreview(args)
      : `Execute ${params.toolName}`;

    const logRes = await executeSql(
      `INSERT INTO ai_action_logs (
        conversation_id, admin_user_id, tool_name, arguments_json, idempotency_key, status, preview_summary
      ) VALUES (?, ?, ?, ?, ?, 'pending_confirmation', ?)`,
      [
        params.conversationId,
        params.admin.id,
        params.toolName,
        JSON.stringify(args),
        idempotencyKey,
        previewSummary,
      ]
    );

    return {
      status: "pending_confirmation" as const,
      actionLogId: logRes.insertId,
      previewSummary,
      result: {
        requiresConfirmation: true,
        actionLogId: logRes.insertId,
        previewSummary,
        message:
          "This sensitive action requires explicit administrator confirmation in the UI before executing.",
      },
    };
  }

  try {
    const result = await tool.execute(args, params.admin);
    await executeSql(
      `INSERT INTO ai_action_logs (
        conversation_id, admin_user_id, tool_name, arguments_json, idempotency_key,
        status, result_json, executed_at
      ) VALUES (?, ?, ?, ?, ?, 'executed', ?, NOW())
      ON DUPLICATE KEY UPDATE status = status`,
      [
        params.conversationId,
        params.admin.id,
        params.toolName,
        JSON.stringify(args),
        idempotencyKey,
        JSON.stringify(result),
      ]
    );
    return { status: "executed" as const, result };
  } catch (err: any) {
    const msg = err?.message || "Tool execution failed";
    await executeSql(
      `INSERT INTO ai_action_logs (
        conversation_id, admin_user_id, tool_name, arguments_json, idempotency_key,
        status, error_message
      ) VALUES (?, ?, ?, ?, ?, 'failed', ?)`,
      [
        params.conversationId,
        params.admin.id,
        params.toolName,
        JSON.stringify(args),
        idempotencyKey,
        msg,
      ]
    );
    return { status: "error" as const, result: { error: msg } };
  }
}

export async function confirmPendingAiAction(params: {
  actionLogId: number;
  decision: "confirm" | "reject";
  admin: AuthenticatedUser;
}) {
  if (!hasPermission(params.admin, "ai.destructive")) {
    throw new Error("Permission denied: ai.destructive required");
  }
  const log = await queryOne<any>(
    "SELECT * FROM ai_action_logs WHERE id = ? LIMIT 1",
    [params.actionLogId]
  );
  if (!log) throw new Error("Action log not found");
  if (log.status !== "pending_confirmation") {
    return { status: log.status, alreadyResolved: true, result: log.result_json };
  }

  if (params.decision === "reject") {
    await executeSql(
      "UPDATE ai_action_logs SET status = 'rejected', confirmed_at = NOW() WHERE id = ?",
      [params.actionLogId]
    );
    return { status: "rejected", actionLogId: params.actionLogId };
  }

  const tool = ADMIN_TOOL_MAP.get(log.tool_name);
  if (!tool) throw new Error(`Unknown tool ${log.tool_name}`);
  if (!hasPermission(params.admin, tool.requiredPermission)) {
    throw new Error(`Missing permission ${tool.requiredPermission}`);
  }

  const args = typeof log.arguments_json === "string" ? JSON.parse(log.arguments_json) : log.arguments_json;
  const result = await tool.execute(args, params.admin);

  await executeSql(
    `UPDATE ai_action_logs
     SET status = 'executed', result_json = ?, confirmed_at = NOW(), executed_at = NOW()
     WHERE id = ?`,
    [JSON.stringify(result), params.actionLogId]
  );
  return { status: "executed", actionLogId: params.actionLogId, result };
}
