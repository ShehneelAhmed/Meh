import crypto from "node:crypto";
import mysql from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runAuthorizedAdminTool, confirmPendingAiAction } from "@/ai/admin/tools";
import { runCustomerTool } from "@/ai/customer/agent";
import { closePool, executeSql, queryOne } from "@/db/pool";
import { runMigrations } from "@/db/migrate";
import { seedDatabase } from "@/db/seed";
import { authenticateUser, registerCustomer } from "@/lib/auth";
import { assertDatabaseEnv } from "@/lib/env";
import { getBusinessAnalytics } from "@/services/analytics.service";
import { getProductBySlug, upsertProduct } from "@/services/catalog.service";
import { createDiscountOrCoupon, evaluateDiscounts } from "@/services/discount.service";
import { adjustVariantStock } from "@/services/inventory.service";
import { getOrderByNumber, placeOrder, updateOrderStatus } from "@/services/order.service";
import { processSafepayWebhook } from "@/services/payment.service";
import { getSiteConfig, publishWebsiteDrafts, updateSiteConfig } from "@/services/settings.service";
import { calculateShippingQuote } from "@/services/shipping.service";

let dbAvailable = false;

beforeAll(async () => {
  try {
    const dbCfg = assertDatabaseEnv();
    const conn = await mysql.createConnection({
      host: dbCfg.host,
      port: dbCfg.port,
      user: dbCfg.user,
      password: dbCfg.password,
    });
    await conn.end();
    await runMigrations();
    await seedDatabase();
    dbAvailable = true;
  } catch (err: any) {
    console.warn(
      `[MySQL Integration Tests Skipped] Could not connect to MySQL (${err?.message}). Configure DB_PASSWORD in .env to run live DB tests.`
    );
  }
});

afterAll(async () => {
  await closePool();
});

describe("End-to-End MySQL Commerce, Inventory, Payments, AI & CMS Integration", () => {
  it("authenticates seeded admin and registers/authenticates a new customer", async (ctx) => {
    if (!dbAvailable) return ctx.skip();

    const adminEmail = (process.env.SEED_ADMIN_EMAIL || "admin@meh.pk").toLowerCase();
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || "ChangeMeNow!2026";
    const admin = await authenticateUser({
      email: adminEmail,
      password: adminPassword,
      scope: "admin",
    });
    expect(admin.userType).toBe("admin");
    expect(admin.roles).toContain("super_admin");

    const uniqueEmail = `test-cust-${Date.now()}@meh.pk`;
    const reg = await registerCustomer({
      fullName: "Test Customer",
      email: uniqueEmail,
      phone: "+923001112233",
      password: "Password!2026",
    });
    expect(reg.email).toBe(uniqueEmail);

    const logged = await authenticateUser({
      email: uniqueEmail,
      password: "Password!2026",
      scope: "customer",
    });
    expect(logged.id).toBe(reg.id);
  });

  it("runs complete product -> variant -> inventory -> checkout -> order status -> analytics workflow", async (ctx) => {
    if (!dbAvailable) return ctx.skip();

    const admin = await queryOne<any>("SELECT id, uuid, full_name, email FROM users WHERE user_type = 'admin' LIMIT 1");
    const adminActor = {
      id: admin.id,
      uuid: admin.uuid,
      fullName: admin.full_name,
      email: admin.email,
      phone: null,
      userType: "admin" as const,
      roles: ["super_admin"],
      permissions: ["products.write", "inventory.write", "orders.write", "ai.destructive"],
    };

    const sku = `TEST-E2E-${Date.now()}`;
    const created = await upsertProduct({
      sku,
      name: `Integration Test Tee ${sku}`,
      originalPrice: 3000,
      salePrice: 2500,
      costPrice: 1000,
      status: "active",
      variants: [{ sizeCode: "M", colorName: "Black", initialStock: 5 }],
      images: [{ imageUrl: "/images/catalog/tee-black.svg", isPrimary: true }],
      adminUserId: admin.id,
    });
    expect(created).toBeTruthy();
    const variantId = created!.variants[0].id;

    // Negative stock prevention
    await expect(
      adjustVariantStock({
        variantId,
        mode: "remove",
        quantity: 99,
        actorUserId: admin.id,
      })
    ).rejects.toThrow(/Insufficient stock/);

    // Place COD order for 2 units
    const checkout = await placeOrder({
      customerName: "Ali Raza",
      customerEmail: `ali-${Date.now()}@example.com`,
      customerPhone: "+923001234567",
      shippingCity: "Karachi",
      shippingAddress: "House 10, DHA Phase 5",
      paymentMethod: "cod",
      items: [{ variantId, quantity: 2 }],
    });
    expect(checkout.order?.order_number).toBeTruthy();
    expect(Number(checkout.order?.subtotal)).toBe(5000);
    expect(Number(checkout.order?.shipping_charge)).toBe(0); // Free shipping >= 5000 in Karachi

    const afterOrder = await getProductBySlug(created!.slug, false);
    expect(Number(afterOrder!.variants[0].quantity_available)).toBe(3);

    // Update order status to shipped -> delivered, then verify analytics
    await updateOrderStatus({
      orderId: checkout.order!.id,
      newStatus: "delivered",
      adminUserId: admin.id,
    });
    const tracked = await getOrderByNumber(checkout.order!.order_number);
    expect(tracked?.order_status).toBe("delivered");
    expect(tracked?.payment_status).toBe("paid");

    const analytics = await getBusinessAnalytics(30);
    expect(analytics.kpis.grossRevenue).toBeGreaterThanOrEqual(5000);
    expect(analytics.kpis.grossProfit).toBeGreaterThan(0);
    expect(analytics.kpis.grossProfit).not.toBe(analytics.kpis.grossRevenue);

    // Concurrency test: remaining 3 units, two orders requesting 2 units simultaneously
    const [r1, r2] = await Promise.allSettled([
      placeOrder({
        customerName: "Concurrent 1",
        customerEmail: "c1@example.com",
        customerPhone: "+92300000001",
        shippingCity: "Lahore",
        shippingAddress: "Gulberg III",
        paymentMethod: "cod",
        items: [{ variantId, quantity: 2 }],
      }),
      placeOrder({
        customerName: "Concurrent 2",
        customerEmail: "c2@example.com",
        customerPhone: "+92300000002",
        shippingCity: "Lahore",
        shippingAddress: "Model Town",
        paymentMethod: "cod",
        items: [{ variantId, quantity: 2 }],
      }),
    ]);
    const fulfilled = [r1, r2].filter((r) => r.status === "fulfilled");
    const rejected = [r1, r2].filter((r) => r.status === "rejected");
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    // Cancel the winning concurrent order -> restocks 2 units back to 3!
    const winningOrder = (fulfilled[0] as PromiseFulfilledResult<any>).value.order;
    await updateOrderStatus({
      orderId: winningOrder.id,
      newStatus: "cancelled",
      reason: "Customer cancelled",
      adminUserId: admin.id,
    });
    const restocked = await getProductBySlug(created!.slug, false);
    expect(Number(restocked!.variants[0].quantity_available)).toBe(3);

    // Admin AI tool: add stock + confirmation gating on delete_product
    const aiStock = await runAuthorizedAdminTool({
      toolName: "adjust_inventory",
      rawArgs: { variantId, mode: "add", quantity: 10 },
      admin: adminActor,
      conversationId: null,
    });
    expect(aiStock.status).toBe("executed");

    const aiDelete = await runAuthorizedAdminTool({
      toolName: "delete_product",
      rawArgs: { productId: created!.id, productName: created!.name },
      admin: adminActor,
      conversationId: null,
    });
    expect(aiDelete.status).toBe("pending_confirmation");
    const confirmed = await confirmPendingAiAction({
      actionLogId: (aiDelete as any).actionLogId,
      decision: "confirm",
      admin: adminActor,
    });
    expect(confirmed.status).toBe("executed");
  });

  it("evaluates discounts, shipping, Safepay webhook idempotency, Customer AI read-only tools, and CMS publish", async (ctx) => {
    if (!dbAvailable) return ctx.skip();

    // Shipping quote check
    const quettaQuote = await calculateShippingQuote({
      city: "Quetta",
      subtotalAfterDiscount: 2000,
    });
    expect(quettaQuote.charge).toBe(350);

    // Discount & coupon calculation
    const admin = await queryOne<any>("SELECT id FROM users WHERE user_type = 'admin' LIMIT 1");
    const couponCode = `TEST${Date.now().toString().slice(-4)}`;
    await createDiscountOrCoupon({
      name: "Test 25% Coupon",
      discountType: "percentage",
      scope: "storewide",
      value: 25,
      couponCode,
      minPurchaseAmount: 1000,
      adminUserId: admin.id,
    });
    const evalRes = await evaluateDiscounts({
      items: [{ productId: 1, categoryId: 1, variantId: 1, unitPrice: 4000, quantity: 1 }],
      couponCode,
      customerEmail: "newbuyer@meh.pk",
    });
    expect(evalRes.discountTotal).toBe(1000);
    expect(evalRes.couponApplied).toBe(couponCode);

    // Customer read-only AI tool never returns cost_price
    const custSearch = await runCustomerTool("search_catalog_products", { query: "Shirt" });
    expect((custSearch as any).products.length).toBeGreaterThan(0);
    expect((custSearch as any).products[0].cost_price).toBeUndefined();

    // CMS draft vs publish
    const originalCfg = await getSiteConfig("published");
    await updateSiteConfig({
      patch: { announcementBar: { text: "Draft Only Banner" } },
      adminUserId: admin.id,
      publishImmediately: false,
    });
    const pubBefore = await getSiteConfig("published");
    expect(pubBefore.announcementBar.text).toBe(originalCfg.announcementBar.text);

    await publishWebsiteDrafts(admin.id);
    const pubAfter = await getSiteConfig("published");
    expect(pubAfter.announcementBar.text).toBe("Draft Only Banner");

    // Restore original announcement text
    await updateSiteConfig({
      patch: { announcementBar: { text: originalCfg.announcementBar.text } },
      adminUserId: admin.id,
      publishImmediately: true,
    });

    // Safepay webhook idempotency (when SAFEPAY_WEBHOOK_SECRET is configured)
    if (process.env.SAFEPAY_WEBHOOK_SECRET) {
      const payload = JSON.stringify({
        id: `evt-${Date.now()}`,
        type: "payment.succeeded",
        data: { tracker: "non-existent-tracker", state: "PAID" },
      });
      const sig = crypto
        .createHmac("sha256", process.env.SAFEPAY_WEBHOOK_SECRET)
        .update(payload, "utf8")
        .digest("hex");
      const first = await processSafepayWebhook({ rawBody: payload, signatureHeader: sig });
      expect(first.status).toBe("payment_not_found");
      const second = await processSafepayWebhook({ rawBody: payload, signatureHeader: sig });
      expect(second.status).toBe("duplicate_ignored");
    }

    // Cleanup test coupon
    await executeSql("DELETE FROM coupons WHERE code = ?", [couponCode]);
  });
});
