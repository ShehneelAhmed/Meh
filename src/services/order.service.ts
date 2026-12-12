import crypto from "node:crypto";
import { executeSql, queryOne, queryRows, withTransaction } from "@/db/pool";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { roundMoney, safeJsonParse } from "@/lib/format";
import { revalidateStorefrontPaths } from "@/lib/cache";
import { recordAdminAudit } from "@/services/audit.service";
import {
  CartLineForDiscount,
  evaluateDiscounts,
  recordPromotionUsageTx,
} from "@/services/discount.service";
import { sendTemplateEmail } from "@/services/email.service";
import {
  commitReservedStockTx,
  reserveStockTx,
  restockOrderItemsTx,
} from "@/services/inventory.service";
import { getPaymentProvider } from "@/services/payment.service";
import { getSiteConfig } from "@/services/settings.service";
import { calculateShippingQuote, getCourierAdapter } from "@/services/shipping.service";

export interface CheckoutInput {
  userId?: number | null;
  cartToken?: string | null;
  items?: Array<{ variantId: number; quantity: number }>;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingCity: string;
  shippingAddress: string;
  postalCode?: string;
  orderNotes?: string;
  couponCode?: string | null;
  paymentMethod: "cod" | "safepay";
  idempotencyKey?: string;
}

export async function getOrCreateCart(params: { userId?: number | null; cartToken?: string | null }) {
  if (params.userId) {
    const existing = await queryOne<any>("SELECT * FROM carts WHERE user_id = ? LIMIT 1", [
      params.userId,
    ]);
    if (existing) return existing;
  }
  if (params.cartToken) {
    const byToken = await queryOne<any>("SELECT * FROM carts WHERE cart_token = ? LIMIT 1", [
      params.cartToken,
    ]);
    if (byToken) {
      if (params.userId && !byToken.user_id) {
        await executeSql("UPDATE carts SET user_id = ? WHERE id = ?", [params.userId, byToken.id]);
      }
      return byToken;
    }
  }

  const token = params.cartToken || crypto.randomUUID();
  const res = await executeSql("INSERT INTO carts (user_id, cart_token) VALUES (?, ?)", [
    params.userId ?? null,
    token,
  ]);
  return { id: res.insertId, user_id: params.userId ?? null, cart_token: token, coupon_code: null };
}

export async function getCartDetails(params: {
  userId?: number | null;
  cartToken?: string | null;
  city?: string;
  couponCodeOverride?: string | null;
}) {
  const cart = await getOrCreateCart(params);
  const rows = await queryRows<any>(
    `SELECT ci.id AS cart_item_id, ci.quantity,
            pv.id AS variant_id, pv.variant_sku, pv.price_override,
            p.id AS product_id, p.category_id, p.name AS product_name, p.slug AS product_slug,
            p.original_price, p.sale_price,
            s.code AS size_code, s.label AS size_label,
            c.name AS color_name, c.hex_code,
            COALESCE(i.quantity_available, 0) AS quantity_available,
            (SELECT image_url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS image_url
     FROM cart_items ci
     INNER JOIN product_variants pv ON pv.id = ci.variant_id
     INNER JOIN products p ON p.id = pv.product_id
     INNER JOIN sizes s ON s.id = pv.size_id
     INNER JOIN colors c ON c.id = pv.color_id
     LEFT JOIN inventory i ON i.variant_id = pv.id
     WHERE ci.cart_id = ? AND p.deleted_at IS NULL AND p.status = 'active'
     ORDER BY ci.id ASC`,
    [cart.id]
  );

  const items = rows.map((r) => {
    const unitPrice = Number(r.price_override ?? r.sale_price ?? r.original_price);
    return {
      ...r,
      unitPrice,
      lineTotal: roundMoney(unitPrice * Number(r.quantity)),
    };
  });

  const subtotal = roundMoney(items.reduce((sum, i) => sum + i.lineTotal, 0));
  const couponCode =
    params.couponCodeOverride !== undefined ? params.couponCodeOverride : cart.coupon_code;

  const discountEval = await evaluateDiscounts({
    items: items.map((i) => ({
      productId: i.product_id,
      categoryId: i.category_id,
      variantId: i.variant_id,
      unitPrice: i.unitPrice,
      quantity: i.quantity,
    })),
    couponCode,
    userId: params.userId,
  });

  const siteConfig = await getSiteConfig("published");
  const afterDiscount = Math.max(0, roundMoney(subtotal - discountEval.discountTotal));
  const shippingQuote = await calculateShippingQuote({
    city: params.city || "Karachi",
    subtotalAfterDiscount: afterDiscount,
    forceFreeShipping: discountEval.freeShipping,
  });

  const taxRate = siteConfig.commerce.taxEnabled ? siteConfig.commerce.taxRatePercent : 0;
  const taxTotal = roundMoney((afterDiscount * taxRate) / 100);
  const grandTotal = roundMoney(
    afterDiscount + (items.length > 0 ? shippingQuote.charge : 0) + taxTotal
  );

  return {
    cartId: cart.id,
    cartToken: cart.cart_token,
    items,
    subtotal,
    discountTotal: discountEval.discountTotal,
    appliedPromotions: discountEval.appliedPromotions,
    couponApplied: discountEval.couponApplied,
    couponError: discountEval.couponError,
    shipping: shippingQuote,
    taxTotal,
    grandTotal,
    currency: siteConfig.commerce.currency,
  };
}

export async function addToCart(params: {
  userId?: number | null;
  cartToken?: string | null;
  variantId: number;
  quantity: number;
}) {
  if (!Number.isInteger(params.quantity) || params.quantity <= 0) {
    throw new AppError("Quantity must be at least 1", 400, "INVALID_QUANTITY");
  }
  const variant = await queryOne<any>(
    `SELECT pv.id, COALESCE(i.quantity_available, 0) AS quantity_available
     FROM product_variants pv
     INNER JOIN products p ON p.id = pv.product_id
     LEFT JOIN inventory i ON i.variant_id = pv.id
     WHERE pv.id = ? AND pv.is_active = 1 AND p.deleted_at IS NULL AND p.status = 'active'
     LIMIT 1`,
    [params.variantId]
  );
  if (!variant) throw new AppError("Product variant not found", 404, "VARIANT_NOT_FOUND");

  const cart = await getOrCreateCart(params);
  const existingItem = await queryOne<{ id: number; quantity: number }>(
    "SELECT id, quantity FROM cart_items WHERE cart_id = ? AND variant_id = ? LIMIT 1",
    [cart.id, params.variantId]
  );

  const nextQty = (existingItem?.quantity ?? 0) + params.quantity;
  if (nextQty > Number(variant.quantity_available)) {
    throw new AppError(
      `Only ${variant.quantity_available} unit(s) currently available in stock`,
      409,
      "INSUFFICIENT_STOCK"
    );
  }

  if (existingItem) {
    await executeSql("UPDATE cart_items SET quantity = ? WHERE id = ?", [nextQty, existingItem.id]);
  } else {
    await executeSql(
      "INSERT INTO cart_items (cart_id, variant_id, quantity) VALUES (?, ?, ?)",
      [cart.id, params.variantId, nextQty]
    );
  }
  return getCartDetails(params);
}

export async function updateCartItemQuantity(params: {
  userId?: number | null;
  cartToken?: string | null;
  variantId: number;
  quantity: number;
}) {
  const cart = await getOrCreateCart(params);
  if (params.quantity <= 0) {
    await executeSql("DELETE FROM cart_items WHERE cart_id = ? AND variant_id = ?", [
      cart.id,
      params.variantId,
    ]);
    return getCartDetails(params);
  }

  const inv = await queryOne<{ quantity_available: number }>(
    "SELECT quantity_available FROM inventory WHERE variant_id = ? LIMIT 1",
    [params.variantId]
  );
  const available = Number(inv?.quantity_available ?? 0);
  if (params.quantity > available) {
    throw new AppError(`Only ${available} unit(s) available in stock`, 409, "INSUFFICIENT_STOCK");
  }

  await executeSql(
    "UPDATE cart_items SET quantity = ? WHERE cart_id = ? AND variant_id = ?",
    [params.quantity, cart.id, params.variantId]
  );
  return getCartDetails(params);
}

export async function placeOrder(input: CheckoutInput) {
  const siteConfig = await getSiteConfig("published");
  if (input.paymentMethod === "cod" && !siteConfig.commerce.codEnabled) {
    throw new AppError("Cash on Delivery is currently disabled", 400, "COD_DISABLED");
  }
  if (input.paymentMethod === "safepay" && !siteConfig.commerce.onlinePaymentEnabled) {
    throw new AppError("Online payments are currently disabled", 400, "ONLINE_PAYMENT_DISABLED");
  }

  // Idempotency protection: return existing order if same idempotencyKey submitted twice
  if (input.idempotencyKey) {
    const existingOrder = await queryOne<any>(
      "SELECT * FROM orders WHERE idempotency_key = ? LIMIT 1",
      [input.idempotencyKey]
    );
    if (existingOrder) {
      const payment = await queryOne<any>(
        "SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1",
        [existingOrder.id]
      );
      return {
        order: existingOrder,
        paymentCheckoutUrl: payment?.checkout_url ?? null,
        idempotentReplay: true,
      };
    }
  }

  // Resolve requested items either from input.items or from database cart
  let requestedItems = input.items ?? [];
  let cartIdToClear: number | null = null;
  if (requestedItems.length === 0 && (input.userId || input.cartToken)) {
    const cart = await getOrCreateCart({ userId: input.userId, cartToken: input.cartToken });
    const rows = await queryRows<{ variant_id: number; quantity: number }>(
      "SELECT variant_id, quantity FROM cart_items WHERE cart_id = ?",
      [cart.id]
    );
    requestedItems = rows.map((r) => ({ variantId: r.variant_id, quantity: r.quantity }));
    cartIdToClear = cart.id;
  }

  if (requestedItems.length === 0) {
    throw new AppError("Your cart is empty", 400, "EMPTY_CART");
  }

  // Deduplicate variantIds in case client sent duplicates
  const qtyByVariant = new Map<number, number>();
  for (const item of requestedItems) {
    qtyByVariant.set(item.variantId, (qtyByVariant.get(item.variantId) ?? 0) + item.quantity);
  }
  const normalizedItems = Array.from(qtyByVariant.entries()).map(([variantId, quantity]) => ({
    variantId,
    quantity,
  }));

  // Fetch authoritative prices and costs from MySQL (never trust client prices)
  const variantIds = normalizedItems.map((i) => i.variantId);
  const dbVariants = await queryRows<any>(
    `SELECT pv.id AS variant_id, pv.variant_sku, pv.price_override,
            p.id AS product_id, p.category_id, p.name AS product_name,
            p.original_price, p.sale_price, p.cost_price, p.status, p.deleted_at,
            s.code AS size_code, s.label AS size_label,
            c.name AS color_name,
            (SELECT image_url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS image_url
     FROM product_variants pv
     INNER JOIN products p ON p.id = pv.product_id
     INNER JOIN sizes s ON s.id = pv.size_id
     INNER JOIN colors c ON c.id = pv.color_id
     WHERE pv.id IN (${variantIds.map(() => "?").join(",")})`,
    variantIds
  );

  const variantMap = new Map(dbVariants.map((v) => [Number(v.variant_id), v]));

  const lineDetails: Array<{
    variantId: number;
    productId: number;
    categoryId: number | null;
    productName: string;
    variantSku: string;
    sizeLabel: string;
    colorName: string;
    imageUrl: string | null;
    unitPrice: number;
    unitCost: number;
    quantity: number;
    lineTotal: number;
  }> = [];

  for (const item of normalizedItems) {
    const v = variantMap.get(item.variantId);
    if (!v || v.deleted_at || v.status !== "active") {
      throw new AppError(`Product variant #${item.variantId} is not available`, 400, "UNAVAILABLE_ITEM");
    }
    const unitPrice = Number(v.price_override ?? v.sale_price ?? v.original_price);
    const unitCost = Number(v.cost_price ?? 0);
    lineDetails.push({
      variantId: item.variantId,
      productId: Number(v.product_id),
      categoryId: v.category_id ? Number(v.category_id) : null,
      productName: v.product_name,
      variantSku: v.variant_sku,
      sizeLabel: v.size_code || v.size_label,
      colorName: v.color_name,
      imageUrl: v.image_url ?? null,
      unitPrice,
      unitCost,
      quantity: item.quantity,
      lineTotal: roundMoney(unitPrice * item.quantity),
    });
  }

  const subtotal = roundMoney(lineDetails.reduce((sum, l) => sum + l.lineTotal, 0));
  const cogsTotal = roundMoney(lineDetails.reduce((sum, l) => sum + l.unitCost * l.quantity, 0));

  const discountInput: CartLineForDiscount[] = lineDetails.map((l) => ({
    productId: l.productId,
    categoryId: l.categoryId,
    variantId: l.variantId,
    unitPrice: l.unitPrice,
    quantity: l.quantity,
  }));

  const discountEval = await evaluateDiscounts({
    items: discountInput,
    couponCode: input.couponCode,
    userId: input.userId,
    customerEmail: input.customerEmail,
  });

  if (input.couponCode?.trim() && discountEval.couponError) {
    throw new AppError(discountEval.couponError, 400, "INVALID_COUPON");
  }

  const afterDiscount = Math.max(0, roundMoney(subtotal - discountEval.discountTotal));
  const shippingQuote = await calculateShippingQuote({
    city: input.shippingCity,
    subtotalAfterDiscount: afterDiscount,
    forceFreeShipping: discountEval.freeShipping,
  });

  if (input.paymentMethod === "cod" && !shippingQuote.codAvailable) {
    throw new AppError(
      `Cash on Delivery is not available for ${input.shippingCity}`,
      400,
      "COD_NOT_AVAILABLE_FOR_CITY"
    );
  }

  const taxRate = siteConfig.commerce.taxEnabled ? siteConfig.commerce.taxRatePercent : 0;
  const taxTotal = roundMoney((afterDiscount * taxRate) / 100);
  const grandTotal = roundMoney(afterDiscount + shippingQuote.charge + taxTotal);
  const orderNumber = `MEH-${Date.now().toString().slice(-6)}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;

  // Execute transactional order creation + atomic stock reservation/deduction
  const createdOrder = await withTransaction(async (conn) => {
    const orderRes = await executeSql(
      `INSERT INTO orders (
        order_number, idempotency_key, user_id, customer_name, customer_email, customer_phone,
        shipping_city, shipping_address, postal_code, order_notes,
        payment_method, payment_status, order_status,
        subtotal, discount_total, shipping_charge, tax_total, grand_total, cost_of_goods_total,
        coupon_code, applied_promotions_json, currency
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orderNumber,
        input.idempotencyKey ?? null,
        input.userId ?? null,
        input.customerName.trim(),
        input.customerEmail.trim().toLowerCase(),
        input.customerPhone.trim(),
        input.shippingCity.trim(),
        input.shippingAddress.trim(),
        input.postalCode?.trim() || null,
        input.orderNotes?.trim() || null,
        input.paymentMethod,
        input.paymentMethod === "cod" ? "pending" : "unpaid",
        "pending",
        subtotal,
        discountEval.discountTotal,
        shippingQuote.charge,
        taxTotal,
        grandTotal,
        cogsTotal,
        discountEval.couponApplied,
        JSON.stringify(discountEval.appliedPromotions),
        siteConfig.commerce.currency,
      ],
      conn
    );
    const orderId = orderRes.insertId;

    for (const line of lineDetails) {
      await conn.execute(
        `INSERT INTO order_items (
          order_id, product_id, variant_id, product_name, variant_sku,
          size_label, color_name, image_url, unit_price, unit_cost, quantity, discount_amount, line_total
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        [
          orderId,
          line.productId,
          line.variantId,
          line.productName,
          line.variantSku,
          line.sizeLabel,
          line.colorName,
          line.imageUrl,
          line.unitPrice,
          line.unitCost,
          line.quantity,
          line.lineTotal,
        ]
      );
    }

    // Reserve stock atomically inside the transaction
    await reserveStockTx(
      conn,
      normalizedItems,
      orderId,
      siteConfig.commerce.reservationExpiryMinutes
    );

    // For COD, commit the stock reservation immediately as an active pending COD order
    if (input.paymentMethod === "cod") {
      await commitReservedStockTx(conn, orderId, input.userId ?? null);
      for (const line of lineDetails) {
        await conn.execute(
          "UPDATE products SET sales_count = sales_count + ? WHERE id = ?",
          [line.quantity, line.productId]
        );
      }
    }

    if (discountEval.appliedPromotions.length > 0) {
      await recordPromotionUsageTx(conn, {
        appliedPromotions: discountEval.appliedPromotions,
        orderId,
        userId: input.userId ?? null,
        customerEmail: input.customerEmail,
      });
    }

    const courier = await getCourierAdapter().createWaybill({
      orderNumber,
      customerName: input.customerName,
      phone: input.customerPhone,
      city: input.shippingCity,
      address: input.shippingAddress,
      codAmount: input.paymentMethod === "cod" ? grandTotal : 0,
    });

    await conn.execute(
      `INSERT INTO shipping (order_id, courier_name, tracking_number, shipment_status, cod_amount, history_json)
       VALUES (?, ?, ?, 'pending', ?, ?)`,
      [
        orderId,
        courier.courierName,
        courier.trackingNumber,
        input.paymentMethod === "cod" ? grandTotal : 0,
        JSON.stringify([
          {
            status: "pending",
            note: `Order placed via ${input.paymentMethod.toUpperCase()}`,
            at: new Date().toISOString(),
          },
        ]),
      ]
    );

    if (cartIdToClear) {
      await conn.execute("DELETE FROM cart_items WHERE cart_id = ?", [cartIdToClear]);
      await conn.execute("UPDATE carts SET coupon_code = NULL WHERE id = ?", [cartIdToClear]);
    }

    await conn.execute(
      `INSERT INTO notifications (audience, title, message, notification_type, link_href)
       VALUES ('admin', ?, ?, 'order', ?)`,
      [
        `New Order ${orderNumber}`,
        `${input.customerName} placed a ${input.paymentMethod.toUpperCase()} order for Rs. ${Math.round(grandTotal).toLocaleString()}`,
        `/admin/orders?search=${orderNumber}`,
      ]
    );

    return { id: orderId, orderNumber };
  });

  // Initiate payment provider record (outside stock TX so Safepay HTTP failure cleanly cancels/releases if needed)
  let checkoutUrl: string | null = null;
  try {
    const provider = getPaymentProvider(input.paymentMethod);
    const payRes = await provider.initiate({
      orderId: createdOrder.id,
      orderNumber: createdOrder.orderNumber,
      amount: grandTotal,
      currency: siteConfig.commerce.currency,
      customerEmail: input.customerEmail,
      redirectUrl: `${env.appUrl}/track-order?order=${createdOrder.orderNumber}&payment=return`,
      cancelUrl: `${env.appUrl}/checkout?cancelled=${createdOrder.orderNumber}`,
    });
    checkoutUrl = payRes.checkoutUrl;

    await executeSql(
      `INSERT INTO payments (order_id, provider, environment, provider_reference, tracker_token, amount, currency, status, checkout_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        createdOrder.id,
        payRes.provider,
        env.safepay.env,
        payRes.providerReference,
        payRes.trackerToken,
        grandTotal,
        siteConfig.commerce.currency,
        payRes.status,
        payRes.checkoutUrl,
      ]
    );
  } catch (err) {
    // Release reserved stock if online payment initiation failed
    if (input.paymentMethod === "safepay") {
      await withTransaction(async (conn) => {
        await restockOrderItemsTx(conn, createdOrder.id, "Payment initiation failed");
        await conn.execute(
          `UPDATE orders SET order_status = 'cancelled', payment_status = 'failed',
           cancelled_reason = 'Payment gateway initiation failed', cancelled_at = NOW() WHERE id = ?`,
          [createdOrder.id]
        );
      });
    }
    throw err;
  }

  // Non-blocking confirmation email
  sendTemplateEmail("order_confirmation", input.customerEmail, {
    brand_name: siteConfig.brand.name,
    customer_name: input.customerName,
    order_number: createdOrder.orderNumber,
    grand_total: `Rs. ${Math.round(grandTotal).toLocaleString()}`,
  }).catch(() => undefined);

  revalidateStorefrontPaths();
  const fullOrder = await getOrderByNumber(createdOrder.orderNumber);
  return {
    order: fullOrder,
    paymentCheckoutUrl: checkoutUrl,
    idempotentReplay: false,
  };
}

export async function getOrderByNumber(orderNumber: string) {
  const order = await queryOne<any>(
    `SELECT o.*, s.courier_name, s.tracking_number, s.shipment_status, s.cod_amount, s.cod_collected, s.history_json
     FROM orders o
     LEFT JOIN shipping s ON s.order_id = o.id
     WHERE o.order_number = ?
     LIMIT 1`,
    [orderNumber]
  );
  if (!order) return null;
  const items = await queryRows<any>("SELECT * FROM order_items WHERE order_id = ?", [order.id]);
  const payments = await queryRows<any>("SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC", [
    order.id,
  ]);
  return {
    ...order,
    applied_promotions: safeJsonParse(order.applied_promotions_json, []),
    shipping_history: safeJsonParse(order.history_json, []),
    items,
    payments,
  };
}

export async function updateOrderStatus(params: {
  orderId: number;
  newStatus: "pending" | "confirmed" | "processing" | "shipped" | "delivered" | "cancelled" | "returned";
  reason?: string;
  adminUserId: number;
  markCodPaid?: boolean;
}) {
  await withTransaction(async (conn) => {
    const [[order]] = await conn.query<any[]>(
      "SELECT * FROM orders WHERE id = ? LIMIT 1 FOR UPDATE",
      [params.orderId]
    );
    if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");

    if (params.newStatus === "cancelled" && order.order_status !== "cancelled") {
      if (order.order_status === "delivered") {
        throw new AppError("Delivered orders must use return/refund workflow instead of cancellation", 400, "ALREADY_DELIVERED");
      }
      await restockOrderItemsTx(
        conn,
        order.id,
        params.reason || "Order cancelled by administrator",
        params.adminUserId
      );
      await conn.execute(
        `UPDATE orders
         SET order_status = 'cancelled', cancelled_reason = ?, cancelled_at = NOW()
         WHERE id = ?`,
        [params.reason || "Cancelled by administrator", order.id]
      );
    } else {
      await conn.execute(
        `UPDATE orders
         SET order_status = ?,
             confirmed_at = CASE WHEN ? IN ('confirmed','processing','shipped','delivered') THEN COALESCE(confirmed_at, NOW()) ELSE confirmed_at END,
             shipped_at = CASE WHEN ? IN ('shipped','delivered') THEN COALESCE(shipped_at, NOW()) ELSE shipped_at END,
             delivered_at = CASE WHEN ? = 'delivered' THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END,
             payment_status = CASE WHEN ? = 1 OR (? = 'delivered' AND payment_method = 'cod') THEN 'paid' ELSE payment_status END
         WHERE id = ?`,
        [
          params.newStatus,
          params.newStatus,
          params.newStatus,
          params.newStatus,
          params.markCodPaid ? 1 : 0,
          params.newStatus,
          order.id,
        ]
      );

      if (params.newStatus === "delivered" && order.payment_method === "cod") {
        await conn.execute(
          `UPDATE shipping SET shipment_status = 'delivered', cod_collected = 1, cod_collected_at = COALESCE(cod_collected_at, NOW()) WHERE order_id = ?`,
          [order.id]
        );
        await conn.execute(
          `UPDATE payments SET status = 'succeeded', verified_at = COALESCE(verified_at, NOW()) WHERE order_id = ? AND provider = 'cod'`,
          [order.id]
        );
      } else if (params.newStatus === "shipped") {
        await conn.execute(
          "UPDATE shipping SET shipment_status = 'dispatched' WHERE order_id = ?",
          [order.id]
        );
      }
    }
  });

  await recordAdminAudit({
    adminUserId: params.adminUserId,
    action: "order.status_update",
    entityType: "orders",
    entityId: params.orderId,
    details: { newStatus: params.newStatus, reason: params.reason },
  });
  revalidateStorefrontPaths();
}

export async function listOrders(filters?: {
  status?: string;
  search?: string;
  userId?: number;
  limit?: number;
}) {
  const clauses: string[] = ["1=1"];
  const params: unknown[] = [];

  if (filters?.status && filters.status !== "all") {
    clauses.push("o.order_status = ?");
    params.push(filters.status);
  }
  if (filters?.userId) {
    clauses.push("o.user_id = ?");
    params.push(filters.userId);
  }
  if (filters?.search) {
    const q = `%${filters.search.trim()}%`;
    clauses.push("(o.order_number LIKE ? OR o.customer_name LIKE ? OR o.customer_email LIKE ? OR o.customer_phone LIKE ?)");
    params.push(q, q, q, q);
  }
  params.push(Math.min(200, filters?.limit ?? 50));

  return queryRows(
    `SELECT o.*, s.tracking_number, s.shipment_status, s.courier_name, s.cod_collected,
            (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count
     FROM orders o
     LEFT JOIN shipping s ON s.order_id = o.id
     WHERE ${clauses.join(" AND ")}
     ORDER BY o.created_at DESC
     LIMIT ?`,
    params
  );
}
