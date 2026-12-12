import { queryOne, queryRows } from "@/db/pool";
import { roundMoney } from "@/lib/format";
import { getInventoryValuation } from "@/services/inventory.service";

export async function getBusinessAnalytics(days = 30) {
  const [orderSummary, monthSummary, todaySummary, refundRow, expenseRows, codStats, counts, invVal] =
    await Promise.all([
      queryOne<any>(
        `SELECT
           COUNT(*) AS total_orders,
           COALESCE(SUM(CASE WHEN order_status != 'cancelled' THEN subtotal + shipping_charge + tax_total ELSE 0 END), 0) AS gross_revenue,
           COALESCE(SUM(CASE WHEN order_status != 'cancelled' THEN discount_total ELSE 0 END), 0) AS total_discounts,
           COALESCE(SUM(CASE WHEN order_status != 'cancelled' THEN grand_total ELSE 0 END), 0) AS net_sales_before_refunds,
           COALESCE(SUM(CASE WHEN order_status != 'cancelled' THEN cost_of_goods_total ELSE 0 END), 0) AS cogs_total,
           COALESCE(SUM(CASE WHEN order_status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_orders
         FROM orders`
      ),
      queryOne<any>(
        `SELECT
           COUNT(*) AS month_orders,
           COALESCE(SUM(CASE WHEN order_status != 'cancelled' THEN grand_total ELSE 0 END), 0) AS month_revenue
         FROM orders
         WHERE YEAR(created_at) = YEAR(CURDATE()) AND MONTH(created_at) = MONTH(CURDATE())`
      ),
      queryOne<any>(
        `SELECT
           COUNT(*) AS today_orders,
           COALESCE(SUM(CASE WHEN order_status != 'cancelled' THEN grand_total ELSE 0 END), 0) AS today_revenue
         FROM orders
         WHERE DATE(created_at) = CURDATE()`
      ),
      queryOne<{ total_refunds: number }>(
        "SELECT COALESCE(SUM(amount), 0) AS total_refunds FROM refunds WHERE status = 'processed'"
      ),
      queryRows<{ category: string; total: number }>(
        "SELECT category, COALESCE(SUM(amount), 0) AS total FROM expenses GROUP BY category"
      ),
      queryOne<any>(
        `SELECT
           COALESCE(SUM(CASE WHEN payment_method = 'cod' AND payment_status = 'paid' THEN grand_total ELSE 0 END), 0) AS cod_collected,
           COALESCE(SUM(CASE WHEN payment_method = 'cod' AND payment_status != 'paid' AND order_status != 'cancelled' THEN grand_total ELSE 0 END), 0) AS cod_pending,
           COALESCE(SUM(CASE WHEN payment_method = 'safepay' AND payment_status = 'paid' THEN grand_total ELSE 0 END), 0) AS online_collected
         FROM orders`
      ),
      queryOne<any>(
        `SELECT
           (SELECT COUNT(*) FROM users WHERE user_type = 'customer' AND deleted_at IS NULL) AS total_customers,
           (SELECT COUNT(*) FROM products WHERE deleted_at IS NULL) AS total_products`
      ),
      getInventoryValuation(),
    ]);

  const grossRevenue = Number(orderSummary?.gross_revenue ?? 0);
  const totalDiscounts = Number(orderSummary?.total_discounts ?? 0);
  const totalRefunds = Number(refundRow?.total_refunds ?? 0);
  const netRevenue = roundMoney(Math.max(0, grossRevenue - totalDiscounts - totalRefunds));
  const cogsTotal = Number(orderSummary?.cogs_total ?? 0);
  const grossProfit = roundMoney(netRevenue - cogsTotal);

  const expensesByCategory: Record<string, number> = {};
  let totalExpenses = 0;
  for (const r of expenseRows) {
    expensesByCategory[r.category] = Number(r.total);
    totalExpenses += Number(r.total);
  }
  const netProfit = roundMoney(grossProfit - totalExpenses);

  const dailySeries = await queryRows<any>(
    `SELECT
       DATE_FORMAT(created_at, '%Y-%m-%d') AS date,
       COUNT(*) AS orders,
       COALESCE(SUM(CASE WHEN order_status != 'cancelled' THEN grand_total ELSE 0 END), 0) AS revenue,
       COALESCE(SUM(CASE WHEN order_status != 'cancelled' THEN grand_total - cost_of_goods_total ELSE 0 END), 0) AS gross_profit
     FROM orders
     WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
     GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
     ORDER BY date ASC`,
    [days]
  );

  const bestSelling = await queryRows<any>(
    `SELECT p.id, p.name, p.slug, p.sku, p.original_price, p.sale_price, p.sales_count,
            (SELECT image_url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS image_url,
            COALESCE((SELECT SUM(oi.quantity) FROM order_items oi INNER JOIN orders o ON o.id = oi.order_id WHERE oi.product_id = p.id AND o.order_status != 'cancelled'), 0) AS order_units_sold,
            COALESCE((SELECT SUM(oi.line_total) FROM order_items oi INNER JOIN orders o ON o.id = oi.order_id WHERE oi.product_id = p.id AND o.order_status != 'cancelled'), 0) AS order_revenue
     FROM products p
     WHERE p.deleted_at IS NULL
     ORDER BY order_units_sold DESC, p.sales_count DESC
     LIMIT 8`
  );

  return {
    kpis: {
      grossRevenue,
      totalDiscounts,
      totalRefunds,
      netRevenue,
      cogsTotal,
      grossProfit,
      totalExpenses: roundMoney(totalExpenses),
      netProfit,
      expensesByCategory,
      todayOrders: Number(todaySummary?.today_orders ?? 0),
      todayRevenue: Number(todaySummary?.today_revenue ?? 0),
      monthOrders: Number(monthSummary?.month_orders ?? 0),
      monthRevenue: Number(monthSummary?.month_revenue ?? 0),
      totalOrders: Number(orderSummary?.total_orders ?? 0),
      pendingOrders: Number(orderSummary?.pending_orders ?? 0),
      totalCustomers: Number(counts?.total_customers ?? 0),
      totalProducts: Number(counts?.total_products ?? 0),
      totalInventoryUnits: Number(invVal?.total_units ?? 0),
      lowStockVariants: Number(invVal?.low_stock_variants ?? 0),
      outOfStockVariants: Number(invVal?.out_of_stock_variants ?? 0),
      inventoryCostValue: Number(invVal?.total_cost_value ?? 0),
      inventoryRetailValue: Number(invVal?.total_retail_value ?? 0),
      codCollected: Number(codStats?.cod_collected ?? 0),
      codPending: Number(codStats?.cod_pending ?? 0),
      onlineCollected: Number(codStats?.online_collected ?? 0),
    },
    dailySeries,
    bestSelling,
  };
}
