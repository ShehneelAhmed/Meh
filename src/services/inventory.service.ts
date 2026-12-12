import { PoolConnection } from "mysql2/promise";
import { queryOne, queryRows, withTransaction } from "@/db/pool";
import { AppError } from "@/lib/errors";
import { revalidateStorefrontPaths } from "@/lib/cache";

export interface StockAdjustmentInput {
  variantId: number;
  mode: "add" | "remove" | "set";
  quantity: number;
  reason?: string;
  referenceType?: string;
  referenceId?: string | number;
  actorUserId?: number | null;
}

export async function adjustVariantStockTx(
  conn: PoolConnection,
  input: StockAdjustmentInput
): Promise<{ variantId: number; before: number; after: number; delta: number }> {
  if (!Number.isInteger(input.quantity) || input.quantity < 0) {
    throw new AppError("Quantity must be a non-negative integer", 400, "INVALID_QUANTITY");
  }

  const [[inv]] = await conn.query<any[]>(
    `SELECT id, quantity_available, quantity_reserved
     FROM inventory
     WHERE variant_id = ?
     FOR UPDATE`,
    [input.variantId]
  );

  let before = 0;
  if (!inv) {
    await conn.execute(
      `INSERT INTO inventory (variant_id, quantity_available, quantity_reserved, low_stock_threshold)
       VALUES (?, 0, 0, 10)`,
      [input.variantId]
    );
  } else {
    before = Number(inv.quantity_available);
  }

  let after = before;
  if (input.mode === "add") {
    after = before + input.quantity;
  } else if (input.mode === "remove") {
    after = before - input.quantity;
  } else {
    after = input.quantity;
  }

  if (after < 0) {
    throw new AppError(
      `Insufficient stock for variant #${input.variantId}. Available: ${before}, requested removal: ${input.quantity}`,
      409,
      "NEGATIVE_STOCK_PREVENTED"
    );
  }

  const delta = after - before;
  await conn.execute(
    "UPDATE inventory SET quantity_available = ? WHERE variant_id = ?",
    [after, input.variantId]
  );

  await conn.execute(
    `INSERT INTO inventory_logs (
      variant_id, change_type, quantity_delta, quantity_before, quantity_after,
      reference_type, reference_id, reason, actor_user_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.variantId,
      input.mode,
      delta,
      before,
      after,
      input.referenceType ?? "manual",
      input.referenceId != null ? String(input.referenceId) : null,
      input.reason ?? null,
      input.actorUserId ?? null,
    ]
  );

  return { variantId: input.variantId, before, after, delta };
}

export async function adjustVariantStock(input: StockAdjustmentInput) {
  const result = await withTransaction((conn) => adjustVariantStockTx(conn, input));
  revalidateStorefrontPaths();
  return result;
}

export async function reserveStockTx(
  conn: PoolConnection,
  items: Array<{ variantId: number; quantity: number }>,
  orderId: number,
  expiryMinutes = 20
): Promise<void> {
  // Sort variantIds deterministically to prevent deadlocks under concurrent checkouts
  const sorted = [...items].sort((a, b) => a.variantId - b.variantId);
  const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);

  for (const item of sorted) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new AppError("Item quantity must be at least 1", 400, "INVALID_QUANTITY");
    }

    const [[row]] = await conn.query<any[]>(
      `SELECT i.quantity_available, i.quantity_reserved, p.name AS product_name,
              s.code AS size_code, c.name AS color_name
       FROM inventory i
       INNER JOIN product_variants pv ON pv.id = i.variant_id
       INNER JOIN products p ON p.id = pv.product_id
       INNER JOIN sizes s ON s.id = pv.size_id
       INNER JOIN colors c ON c.id = pv.color_id
       WHERE i.variant_id = ? AND pv.is_active = 1 AND p.deleted_at IS NULL
       FOR UPDATE`,
      [item.variantId]
    );

    if (!row) {
      throw new AppError(`Product variant #${item.variantId} is unavailable`, 404, "VARIANT_NOT_FOUND");
    }

    const available = Number(row.quantity_available);
    if (available < item.quantity) {
      throw new AppError(
        `Insufficient stock for ${row.product_name} (${row.color_name} / ${row.size_code}). Only ${available} left.`,
        409,
        "INSUFFICIENT_STOCK"
      );
    }

    const after = available - item.quantity;
    await conn.execute(
      `UPDATE inventory
       SET quantity_available = ?, quantity_reserved = quantity_reserved + ?
       WHERE variant_id = ?`,
      [after, item.quantity, item.variantId]
    );

    await conn.execute(
      `INSERT INTO inventory_reservations (variant_id, order_id, quantity, status, expires_at)
       VALUES (?, ?, ?, 'active', ?)`,
      [item.variantId, orderId, item.quantity, expiresAt]
    );

    await conn.execute(
      `INSERT INTO inventory_logs (
        variant_id, change_type, quantity_delta, quantity_before, quantity_after,
        reference_type, reference_id, reason
      ) VALUES (?, 'reserve', ?, ?, ?, 'order', ?, 'Checkout stock reservation')`,
      [item.variantId, -item.quantity, available, after, String(orderId)]
    );
  }
}

export async function commitReservedStockTx(
  conn: PoolConnection,
  orderId: number,
  actorUserId?: number | null
): Promise<boolean> {
  const [reservations] = await conn.query<any[]>(
    `SELECT id, variant_id, quantity
     FROM inventory_reservations
     WHERE order_id = ? AND status = 'active'
     ORDER BY variant_id ASC
     FOR UPDATE`,
    [orderId]
  );

  if (reservations.length === 0) {
    // Already committed or released -> idempotent no-op
    return false;
  }

  for (const res of reservations) {
    const [[inv]] = await conn.query<any[]>(
      "SELECT quantity_available, quantity_reserved FROM inventory WHERE variant_id = ? FOR UPDATE",
      [res.variant_id]
    );
    const reservedBefore = Number(inv?.quantity_reserved ?? 0);
    const deduct = Math.min(reservedBefore, Number(res.quantity));
    await conn.execute(
      "UPDATE inventory SET quantity_reserved = quantity_reserved - ? WHERE variant_id = ?",
      [deduct, res.variant_id]
    );
    await conn.execute(
      "UPDATE inventory_reservations SET status = 'committed' WHERE id = ?",
      [res.id]
    );
    await conn.execute(
      `INSERT INTO inventory_logs (
        variant_id, change_type, quantity_delta, quantity_before, quantity_after,
        reference_type, reference_id, reason, actor_user_id
      ) VALUES (?, 'sale', 0, ?, ?, 'order', ?, 'Stock committed for confirmed/paid order', ?)`,
      [
        res.variant_id,
        Number(inv?.quantity_available ?? 0),
        Number(inv?.quantity_available ?? 0),
        String(orderId),
        actorUserId ?? null,
      ]
    );
  }

  return true;
}

export async function releaseReservedStockTx(
  conn: PoolConnection,
  orderId: number,
  reason: string,
  actorUserId?: number | null
): Promise<boolean> {
  const [reservations] = await conn.query<any[]>(
    `SELECT id, variant_id, quantity
     FROM inventory_reservations
     WHERE order_id = ? AND status = 'active'
     ORDER BY variant_id ASC
     FOR UPDATE`,
    [orderId]
  );

  if (reservations.length === 0) return false;

  for (const res of reservations) {
    const [[inv]] = await conn.query<any[]>(
      "SELECT quantity_available, quantity_reserved FROM inventory WHERE variant_id = ? FOR UPDATE",
      [res.variant_id]
    );
    const availableBefore = Number(inv?.quantity_available ?? 0);
    const reservedBefore = Number(inv?.quantity_reserved ?? 0);
    const releaseQty = Math.min(reservedBefore, Number(res.quantity));
    const availableAfter = availableBefore + Number(res.quantity);

    await conn.execute(
      `UPDATE inventory
       SET quantity_available = ?, quantity_reserved = quantity_reserved - ?
       WHERE variant_id = ?`,
      [availableAfter, releaseQty, res.variant_id]
    );
    await conn.execute(
      "UPDATE inventory_reservations SET status = 'released' WHERE id = ?",
      [res.id]
    );
    await conn.execute(
      `INSERT INTO inventory_logs (
        variant_id, change_type, quantity_delta, quantity_before, quantity_after,
        reference_type, reference_id, reason, actor_user_id
      ) VALUES (?, 'release', ?, ?, ?, 'order', ?, ?, ?)`,
      [
        res.variant_id,
        Number(res.quantity),
        availableBefore,
        availableAfter,
        String(orderId),
        reason,
        actorUserId ?? null,
      ]
    );
  }

  return true;
}

export async function restockOrderItemsTx(
  conn: PoolConnection,
  orderId: number,
  reason: string,
  actorUserId?: number | null
): Promise<void> {
  // First release any active reservations; if none were active, check committed reservations and restore
  const released = await releaseReservedStockTx(conn, orderId, reason, actorUserId);
  if (released) return;

  const [committed] = await conn.query<any[]>(
    `SELECT id, variant_id, quantity
     FROM inventory_reservations
     WHERE order_id = ? AND status = 'committed'
     ORDER BY variant_id ASC
     FOR UPDATE`,
    [orderId]
  );

  for (const res of committed) {
    const [[inv]] = await conn.query<any[]>(
      "SELECT quantity_available FROM inventory WHERE variant_id = ? FOR UPDATE",
      [res.variant_id]
    );
    const before = Number(inv?.quantity_available ?? 0);
    const after = before + Number(res.quantity);
    await conn.execute(
      "UPDATE inventory SET quantity_available = ? WHERE variant_id = ?",
      [after, res.variant_id]
    );
    await conn.execute(
      "UPDATE inventory_reservations SET status = 'released' WHERE id = ?",
      [res.id]
    );
    await conn.execute(
      `INSERT INTO inventory_logs (
        variant_id, change_type, quantity_delta, quantity_before, quantity_after,
        reference_type, reference_id, reason, actor_user_id
      ) VALUES (?, 'cancel', ?, ?, ?, 'order', ?, ?, ?)`,
      [
        res.variant_id,
        Number(res.quantity),
        before,
        after,
        String(orderId),
        reason,
        actorUserId ?? null,
      ]
    );
  }
}

export async function releaseExpiredReservations(): Promise<number> {
  return withTransaction(async (conn) => {
    const [expiredOrders] = await conn.query<any[]>(
      `SELECT DISTINCT order_id
       FROM inventory_reservations
       WHERE status = 'active' AND expires_at < NOW() AND order_id IS NOT NULL`
    );
    let count = 0;
    for (const row of expiredOrders) {
      const ok = await releaseReservedStockTx(
        conn,
        row.order_id,
        "Reservation expired due to unpaid/abandoned checkout"
      );
      if (ok) {
        await conn.execute(
          `UPDATE orders
           SET order_status = 'cancelled', payment_status = 'failed',
               cancelled_reason = 'Checkout payment reservation expired', cancelled_at = NOW()
           WHERE id = ? AND order_status = 'pending' AND payment_method = 'safepay' AND payment_status IN ('unpaid', 'pending')`,
          [row.order_id]
        );
        count += 1;
      }
    }
    return count;
  });
}

export async function listInventoryItems(filters?: {
  search?: string;
  lowStockOnly?: boolean;
  outOfStockOnly?: boolean;
  thresholdOverride?: number;
}) {
  const params: unknown[] = [];
  const clauses = ["p.deleted_at IS NULL"];

  if (filters?.search) {
    const q = `%${filters.search.trim()}%`;
    clauses.push("(p.name LIKE ? OR p.sku LIKE ? OR pv.variant_sku LIKE ? OR c.name LIKE ?)");
    params.push(q, q, q, q);
  }
  if (filters?.outOfStockOnly) {
    clauses.push("COALESCE(i.quantity_available, 0) = 0");
  } else if (filters?.lowStockOnly) {
    if (filters.thresholdOverride != null) {
      clauses.push("COALESCE(i.quantity_available, 0) < ?");
      params.push(filters.thresholdOverride);
    } else {
      clauses.push("COALESCE(i.quantity_available, 0) <= COALESCE(i.low_stock_threshold, 10)");
    }
  }

  return queryRows(
    `SELECT
       pv.id AS variant_id,
       pv.variant_sku,
       p.id AS product_id,
       p.name AS product_name,
       p.slug AS product_slug,
       p.sku AS product_sku,
       p.original_price,
       p.sale_price,
       p.cost_price,
       s.code AS size_code,
       s.label AS size_label,
       c.name AS color_name,
       c.hex_code AS color_hex,
       COALESCE(i.quantity_available, 0) AS quantity_available,
       COALESCE(i.quantity_reserved, 0) AS quantity_reserved,
       COALESCE(i.low_stock_threshold, 10) AS low_stock_threshold,
       i.updated_at
     FROM product_variants pv
     INNER JOIN products p ON p.id = pv.product_id
     INNER JOIN sizes s ON s.id = pv.size_id
     INNER JOIN colors c ON c.id = pv.color_id
     LEFT JOIN inventory i ON i.variant_id = pv.id
     WHERE ${clauses.join(" AND ")}
     ORDER BY COALESCE(i.quantity_available, 0) ASC, p.name ASC`,
    params
  );
}

export async function getInventoryValuation() {
  return queryOne<{
    total_units: number;
    reserved_units: number;
    total_cost_value: number;
    total_retail_value: number;
    low_stock_variants: number;
    out_of_stock_variants: number;
  }>(
    `SELECT
       COALESCE(SUM(i.quantity_available), 0) AS total_units,
       COALESCE(SUM(i.quantity_reserved), 0) AS reserved_units,
       COALESCE(SUM(i.quantity_available * p.cost_price), 0) AS total_cost_value,
       COALESCE(SUM(i.quantity_available * COALESCE(p.sale_price, p.original_price)), 0) AS total_retail_value,
       COALESCE(SUM(CASE WHEN i.quantity_available > 0 AND i.quantity_available <= i.low_stock_threshold THEN 1 ELSE 0 END), 0) AS low_stock_variants,
       COALESCE(SUM(CASE WHEN i.quantity_available = 0 THEN 1 ELSE 0 END), 0) AS out_of_stock_variants
     FROM inventory i
     INNER JOIN product_variants pv ON pv.id = i.variant_id
     INNER JOIN products p ON p.id = pv.product_id
     WHERE p.deleted_at IS NULL AND pv.is_active = 1`
  );
}

export async function listInventoryLogs(limit = 80, variantId?: number) {
  const params: unknown[] = [];
  let where = "1=1";
  if (variantId) {
    where = "l.variant_id = ?";
    params.push(variantId);
  }
  params.push(limit);

  return queryRows(
    `SELECT l.*, pv.variant_sku, p.name AS product_name, s.code AS size_code, c.name AS color_name,
            u.full_name AS actor_name
     FROM inventory_logs l
     INNER JOIN product_variants pv ON pv.id = l.variant_id
     INNER JOIN products p ON p.id = pv.product_id
     INNER JOIN sizes s ON s.id = pv.size_id
     INNER JOIN colors c ON c.id = pv.color_id
     LEFT JOIN users u ON u.id = l.actor_user_id
     WHERE ${where}
     ORDER BY l.created_at DESC, l.id DESC
     LIMIT ?`,
    params
  );
}
