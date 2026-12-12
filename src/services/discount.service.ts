import { PoolConnection } from "mysql2/promise";
import { executeSql, queryOne, queryRows, withTransaction } from "@/db/pool";
import { revalidateStorefrontPaths } from "@/lib/cache";
import { AppError } from "@/lib/errors";
import { roundMoney, safeJsonParse } from "@/lib/format";
import { recordAdminAudit } from "@/services/audit.service";

export interface CartLineForDiscount {
  productId: number;
  categoryId: number | null;
  variantId: number;
  unitPrice: number;
  quantity: number;
}

export interface EvaluatedPromotion {
  discountId: number;
  couponId: number | null;
  couponCode: string | null;
  name: string;
  discountType: string;
  amountSaved: number;
  grantsFreeShipping: boolean;
}

export interface DiscountEvaluationResult {
  discountTotal: number;
  freeShipping: boolean;
  appliedPromotions: EvaluatedPromotion[];
  couponApplied: string | null;
  couponError: string | null;
}

export async function evaluateDiscounts(params: {
  items: CartLineForDiscount[];
  couponCode?: string | null;
  userId?: number | null;
  customerEmail?: string | null;
}): Promise<DiscountEvaluationResult> {
  if (params.items.length === 0) {
    return {
      discountTotal: 0,
      freeShipping: false,
      appliedPromotions: [],
      couponApplied: null,
      couponError: null,
    };
  }

  const subtotal = roundMoney(
    params.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)
  );
  const normalizedCode = params.couponCode?.trim().toUpperCase() || null;

  const activeDiscounts = await queryRows<any>(
    `SELECT d.*
     FROM discounts d
     WHERE d.is_active = 1
       AND (d.starts_at IS NULL OR d.starts_at <= NOW())
       AND (d.ends_at IS NULL OR d.ends_at >= NOW())
     ORDER BY d.priority ASC, d.id ASC`
  );

  let couponRow: any = null;
  let couponError: string | null = null;
  if (normalizedCode) {
    couponRow = await queryOne<any>(
      `SELECT c.*, d.id AS d_id
       FROM coupons c
       INNER JOIN discounts d ON d.id = c.discount_id
       WHERE UPPER(c.code) = ?
       LIMIT 1`,
      [normalizedCode]
    );
    if (!couponRow) {
      couponError = "Invalid coupon code";
    } else if (!couponRow.is_active) {
      couponError = "This coupon is no longer active";
      couponRow = null;
    } else if (
      (couponRow.starts_at && new Date(couponRow.starts_at) > new Date()) ||
      (couponRow.ends_at && new Date(couponRow.ends_at) < new Date())
    ) {
      couponError = "This coupon has expired or is not active yet";
      couponRow = null;
    } else if (
      couponRow.usage_limit != null &&
      Number(couponRow.usage_count) >= Number(couponRow.usage_limit)
    ) {
      couponError = "This coupon has reached its global usage limit";
      couponRow = null;
    } else if (couponRow.per_customer_limit != null && (params.userId || params.customerEmail)) {
      const usedRow = await queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM promotion_usage
         WHERE coupon_id = ? AND (${params.userId ? "user_id = ?" : "customer_email = ?"})`,
        [couponRow.id, params.userId ?? params.customerEmail?.toLowerCase()]
      );
      if (Number(usedRow?.cnt ?? 0) >= Number(couponRow.per_customer_limit)) {
        couponError = "You have already used this coupon the maximum number of times";
        couponRow = null;
      }
    }
  }

  // Load product/category targeting maps
  const discountIds = activeDiscounts.map((d) => d.id);
  const prodTargets = new Map<number, Set<number>>();
  const catTargets = new Map<number, Set<number>>();
  if (discountIds.length > 0) {
    const placeholders = discountIds.map(() => "?").join(",");
    const dpRows = await queryRows<{ discount_id: number; product_id: number }>(
      `SELECT discount_id, product_id FROM discount_products WHERE discount_id IN (${placeholders})`,
      discountIds
    );
    for (const r of dpRows) {
      const set = prodTargets.get(r.discount_id) ?? new Set<number>();
      set.add(r.product_id);
      prodTargets.set(r.discount_id, set);
    }

    const dcRows = await queryRows<{ discount_id: number; category_id: number }>(
      `SELECT discount_id, category_id FROM discount_categories WHERE discount_id IN (${placeholders})`,
      discountIds
    );
    for (const r of dcRows) {
      const set = catTargets.get(r.discount_id) ?? new Set<number>();
      set.add(r.category_id);
      catTargets.set(r.discount_id, set);
    }
  }

  let isFirstOrderCustomer = true;
  if (params.userId || params.customerEmail) {
    const prior = await queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM orders
       WHERE order_status != 'cancelled'
         AND (${params.userId ? "user_id = ?" : "customer_email = ?"})`,
      [params.userId ?? params.customerEmail?.toLowerCase()]
    );
    isFirstOrderCustomer = Number(prior?.cnt ?? 0) === 0;
  }

  const eligibleCandidates: EvaluatedPromotion[] = [];

  for (const d of activeDiscounts) {
    const isMatchedCoupon = couponRow && Number(couponRow.discount_id) === Number(d.id);
    if (d.requires_coupon && !isMatchedCoupon) continue;

    if (d.usage_limit != null && Number(d.usage_count) >= Number(d.usage_limit)) {
      if (isMatchedCoupon) couponError = "Promotion usage limit reached";
      continue;
    }

    if (d.per_customer_limit != null && (params.userId || params.customerEmail)) {
      const usedRow = await queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM promotion_usage
         WHERE discount_id = ? AND (${params.userId ? "user_id = ?" : "customer_email = ?"})`,
        [d.id, params.userId ?? params.customerEmail?.toLowerCase()]
      );
      if (Number(usedRow?.cnt ?? 0) >= Number(d.per_customer_limit)) {
        if (isMatchedCoupon) couponError = "Per-customer discount limit reached";
        continue;
      }
    }

    if (d.scope === "first_order" && !isFirstOrderCustomer) {
      if (isMatchedCoupon) couponError = "This offer is valid for first-time orders only";
      continue;
    }

    if (d.scope === "customer" && (!params.userId || Number(d.target_customer_id) !== params.userId)) {
      if (isMatchedCoupon) couponError = "This coupon is restricted to a specific customer account";
      continue;
    }

    if (subtotal < Number(d.min_purchase_amount ?? 0)) {
      if (isMatchedCoupon) {
        couponError = `Minimum order of Rs. ${Number(d.min_purchase_amount).toLocaleString()} required for ${normalizedCode}`;
      }
      continue;
    }

    const excluded = new Set<number>(safeJsonParse<number[]>(d.excluded_product_ids_json, []));
    const pSet = prodTargets.get(d.id);
    const cSet = catTargets.get(d.id);

    const eligibleLines = params.items.filter((line) => {
      if (excluded.has(line.productId)) return false;
      if (d.scope === "product") return pSet ? pSet.has(line.productId) : false;
      if (d.scope === "category") return cSet && line.categoryId ? cSet.has(line.categoryId) : false;
      return true;
    });

    const eligibleSubtotal = roundMoney(
      eligibleLines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0)
    );
    if (eligibleSubtotal <= 0 && d.discount_type !== "free_shipping") {
      if (isMatchedCoupon) couponError = "Coupon does not apply to items in your cart";
      continue;
    }

    let amountSaved = 0;
    let grantsFreeShipping = false;

    if (d.discount_type === "percentage") {
      amountSaved = roundMoney((eligibleSubtotal * Number(d.value)) / 100);
    } else if (d.discount_type === "fixed") {
      amountSaved = roundMoney(Math.min(eligibleSubtotal, Number(d.value)));
    } else if (d.discount_type === "free_shipping") {
      grantsFreeShipping = true;
    } else if (d.discount_type === "bogo" || d.discount_type === "buy_x_get_y") {
      const buyQty = d.discount_type === "bogo" ? 1 : Math.max(1, Number(d.buy_quantity ?? 2));
      const getQty = d.discount_type === "bogo" ? 1 : Math.max(1, Number(d.get_quantity ?? 1));
      const unitPricesExpanded: number[] = [];
      for (const l of eligibleLines) {
        for (let q = 0; q < l.quantity; q++) unitPricesExpanded.push(l.unitPrice);
      }
      unitPricesExpanded.sort((a, b) => a - b); // Cheapest units become free per standard retail rule
      const bundleSize = buyQty + getQty;
      const freeUnits = Math.floor(unitPricesExpanded.length / bundleSize) * getQty;
      for (let i = 0; i < freeUnits; i++) {
        amountSaved = roundMoney(amountSaved + unitPricesExpanded[i]);
      }
    }

    if (d.max_discount_amount != null && amountSaved > Number(d.max_discount_amount)) {
      amountSaved = roundMoney(Number(d.max_discount_amount));
    }

    if (amountSaved > 0 || grantsFreeShipping) {
      eligibleCandidates.push({
        discountId: d.id,
        couponId: isMatchedCoupon ? couponRow.id : null,
        couponCode: isMatchedCoupon ? couponRow.code : null,
        name: d.name,
        discountType: d.discount_type,
        amountSaved,
        grantsFreeShipping,
      });
    }
  }

  // Priority & Stacking Resolution:
  // Take highest-priority / coupon-backed non-stackable offer, plus any stackable offers, capped at subtotal.
  const appliedPromotions: EvaluatedPromotion[] = [];
  let nonStackableUsed = false;
  let runningDiscount = 0;
  let freeShipping = false;

  // Prefer coupon-matched offers first if user explicitly entered a valid coupon
  const ordered = [...eligibleCandidates].sort((a, b) => {
    if (a.couponId && !b.couponId) return -1;
    if (!a.couponId && b.couponId) return 1;
    return b.amountSaved - a.amountSaved;
  });

  for (const cand of ordered) {
    const dbRow = activeDiscounts.find((d) => d.id === cand.discountId);
    const isStackable = Boolean(dbRow?.is_stackable);
    if (!isStackable && nonStackableUsed) continue;

    const remainingCap = roundMoney(Math.max(0, subtotal - runningDiscount));
    const clampedSaved = Math.min(cand.amountSaved, remainingCap);
    if (clampedSaved > 0 || cand.grantsFreeShipping) {
      appliedPromotions.push({
        ...cand,
        amountSaved: clampedSaved,
      });
      runningDiscount = roundMoney(runningDiscount + clampedSaved);
      if (cand.grantsFreeShipping) freeShipping = true;
      if (!isStackable) nonStackableUsed = true;
    }
  }

  const couponMatched = appliedPromotions.find((p) => p.couponCode);

  return {
    discountTotal: runningDiscount,
    freeShipping,
    appliedPromotions,
    couponApplied: couponMatched?.couponCode ?? null,
    couponError: normalizedCode && !couponMatched ? couponError || "Coupon is not applicable" : null,
  };
}

export async function recordPromotionUsageTx(
  conn: PoolConnection,
  params: {
    appliedPromotions: EvaluatedPromotion[];
    orderId: number;
    userId: number | null;
    customerEmail: string;
  }
) {
  for (const promo of params.appliedPromotions) {
    await conn.execute(
      `INSERT INTO promotion_usage (discount_id, coupon_id, order_id, user_id, customer_email, discount_amount)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        promo.discountId,
        promo.couponId,
        params.orderId,
        params.userId,
        params.customerEmail.toLowerCase(),
        promo.amountSaved,
      ]
    );
    await conn.execute(
      "UPDATE discounts SET usage_count = usage_count + 1 WHERE id = ?",
      [promo.discountId]
    );
    if (promo.couponId) {
      await conn.execute(
        "UPDATE coupons SET usage_count = usage_count + 1 WHERE id = ?",
        [promo.couponId]
      );
    }
  }
}

export async function listDiscountsWithStats() {
  const discounts = await queryRows<any>(
    `SELECT d.*,
       c.code AS coupon_code,
       c.usage_count AS coupon_usage_count,
       c.usage_limit AS coupon_usage_limit,
       pc.name AS campaign_name,
       COALESCE((SELECT SUM(pu.discount_amount) FROM promotion_usage pu WHERE pu.discount_id = d.id), 0) AS total_discount_given,
       COALESCE((SELECT SUM(o.grand_total) FROM promotion_usage pu INNER JOIN orders o ON o.id = pu.order_id WHERE pu.discount_id = d.id AND o.order_status != 'cancelled'), 0) AS attributed_revenue
     FROM discounts d
     LEFT JOIN coupons c ON c.discount_id = d.id
     LEFT JOIN promotion_campaigns pc ON pc.id = d.campaign_id
     ORDER BY d.created_at DESC`
  );
  return discounts;
}

export async function createDiscountOrCoupon(input: {
  name: string;
  description?: string;
  discountType: "percentage" | "fixed" | "bogo" | "buy_x_get_y" | "free_shipping";
  scope: "storewide" | "category" | "product" | "first_order" | "min_cart" | "customer";
  value: number;
  buyQuantity?: number | null;
  getQuantity?: number | null;
  minPurchaseAmount?: number;
  maxDiscountAmount?: number | null;
  priority?: number;
  isStackable?: boolean;
  couponCode?: string | null;
  usageLimit?: number | null;
  perCustomerLimit?: number | null;
  productIds?: number[];
  categoryIds?: number[];
  excludedProductIds?: number[];
  startsAt?: string | null;
  endsAt?: string | null;
  campaignId?: number | null;
  adminUserId: number;
}) {
  const discountId = await withTransaction(async (conn) => {
    const requiresCoupon = Boolean(input.couponCode && input.couponCode.trim());
    const res = await executeSql(
      `INSERT INTO discounts (
        campaign_id, name, description, discount_type, scope, value,
        buy_quantity, get_quantity, min_purchase_amount, max_discount_amount,
        excluded_product_ids_json, priority, is_stackable, requires_coupon,
        usage_limit, per_customer_limit, starts_at, ends_at, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        input.campaignId ?? null,
        input.name.trim(),
        input.description ?? null,
        input.discountType,
        input.scope,
        input.value,
        input.buyQuantity ?? null,
        input.getQuantity ?? null,
        input.minPurchaseAmount ?? 0,
        input.maxDiscountAmount ?? null,
        JSON.stringify(input.excludedProductIds ?? []),
        input.priority ?? 10,
        input.isStackable ? 1 : 0,
        requiresCoupon ? 1 : 0,
        input.usageLimit ?? null,
        input.perCustomerLimit ?? null,
        input.startsAt ? new Date(input.startsAt) : null,
        input.endsAt ? new Date(input.endsAt) : null,
      ],
      conn
    );
    const did = res.insertId;

    if (requiresCoupon && input.couponCode) {
      const code = input.couponCode.trim().toUpperCase();
      const existing = await queryOne<{ id: number }>(
        "SELECT id FROM coupons WHERE code = ? LIMIT 1",
        [code],
        conn
      );
      if (existing) {
        throw new AppError(`Coupon code ${code} already exists`, 409, "COUPON_EXISTS");
      }
      await conn.execute(
        `INSERT INTO coupons (discount_id, code, usage_limit, per_customer_limit, starts_at, ends_at, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [
          did,
          code,
          input.usageLimit ?? null,
          input.perCustomerLimit ?? 1,
          input.startsAt ? new Date(input.startsAt) : null,
          input.endsAt ? new Date(input.endsAt) : null,
        ]
      );
    }

    if (input.productIds) {
      for (const pid of input.productIds) {
        await conn.execute(
          "INSERT IGNORE INTO discount_products (discount_id, product_id) VALUES (?, ?)",
          [did, pid]
        );
      }
    }
    if (input.categoryIds) {
      for (const cid of input.categoryIds) {
        await conn.execute(
          "INSERT IGNORE INTO discount_categories (discount_id, category_id) VALUES (?, ?)",
          [did, cid]
        );
      }
    }

    return did;
  });

  await recordAdminAudit({
    adminUserId: input.adminUserId,
    action: "discount.create",
    entityType: "discounts",
    entityId: discountId,
    details: { name: input.name, couponCode: input.couponCode },
  });
  revalidateStorefrontPaths();
  return queryOne("SELECT * FROM discounts WHERE id = ?", [discountId]);
}
