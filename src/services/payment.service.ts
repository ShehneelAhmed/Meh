import crypto from "node:crypto";
import { queryOne, queryRows, withTransaction } from "@/db/pool";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { timingSafeEqualHex } from "@/lib/security";
import { commitReservedStockTx, releaseReservedStockTx } from "@/services/inventory.service";

export interface PaymentInitiationInput {
  orderId: number;
  orderNumber: string;
  amount: number;
  currency: string;
  customerEmail: string;
  redirectUrl: string;
  cancelUrl: string;
}

export interface PaymentInitiationResult {
  provider: "cod" | "safepay";
  status: "pending" | "initiated";
  checkoutUrl: string | null;
  trackerToken: string | null;
  providerReference: string | null;
}

export interface PaymentProvider {
  id: "cod" | "safepay";
  initiate(input: PaymentInitiationInput): Promise<PaymentInitiationResult>;
}

class CashOnDeliveryProvider implements PaymentProvider {
  readonly id = "cod" as const;

  async initiate(input: PaymentInitiationInput): Promise<PaymentInitiationResult> {
    return {
      provider: "cod",
      status: "pending",
      checkoutUrl: null,
      trackerToken: null,
      providerReference: `COD-${input.orderNumber}`,
    };
  }
}

class SafepayProvider implements PaymentProvider {
  readonly id = "safepay" as const;

  private getBaseUrl() {
    return env.safepay.env === "production"
      ? "https://api.getsafepay.com"
      : "https://sandbox.api.getsafepay.com";
  }

  private getCheckoutBaseUrl() {
    return env.safepay.env === "production"
      ? "https://getsafepay.com/checkout/pay"
      : "https://sandbox.api.getsafepay.com/checkout/pay";
  }

  async initiate(input: PaymentInitiationInput): Promise<PaymentInitiationResult> {
    if (!env.safepay.apiKey || !env.safepay.secretKey) {
      throw new AppError(
        "Safepay online payment gateway is not configured. Please set SAFEPAY_API_KEY and SAFEPAY_SECRET_KEY or select Cash on Delivery.",
        503,
        "SAFEPAY_NOT_CONFIGURED"
      );
    }

    const res = await fetch(`${this.getBaseUrl()}/order/v1/init`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client: env.safepay.apiKey,
        amount: Math.round(input.amount),
        currency: input.currency || "PKR",
        environment: env.safepay.env,
      }),
    });

    if (!res.ok) {
      const txt = await res.text();
      logger.error("Safepay tracker initiation failed", { status: res.status, txt });
      throw new AppError("Failed to initialize Safepay checkout session", 502, "SAFEPAY_INIT_FAILED");
    }

    const json = (await res.json()) as { data?: { token?: string } };
    const tracker = json.data?.token;
    if (!tracker) {
      throw new AppError("Safepay did not return a payment tracker token", 502, "SAFEPAY_NO_TOKEN");
    }

    const params = new URLSearchParams({
      env: env.safepay.env,
      beacon: tracker,
      source: "custom",
      order_id: input.orderNumber,
      redirect_url: input.redirectUrl,
      cancel_url: input.cancelUrl,
    });

    return {
      provider: "safepay",
      status: "initiated",
      checkoutUrl: `${this.getCheckoutBaseUrl()}?${params.toString()}`,
      trackerToken: tracker,
      providerReference: tracker,
    };
  }

  async verifyTrackerServerSide(trackerToken: string): Promise<{ paid: boolean; rawState: string }> {
    if (!env.safepay.apiKey || !env.safepay.secretKey) {
      throw new AppError("Safepay credentials missing", 503, "SAFEPAY_NOT_CONFIGURED");
    }

    const res = await fetch(`${this.getBaseUrl()}/reporter/api/v1/payments/${encodeURIComponent(trackerToken)}`, {
      method: "GET",
      headers: {
        "X-SFPY-MERCHANT-SECRET": env.safepay.secretKey,
      },
    });
    if (!res.ok) {
      return { paid: false, rawState: `HTTP_${res.status}` };
    }
    const json = (await res.json()) as { data?: { state?: string } };
    const state = (json.data?.state || "").toUpperCase();
    return { paid: state === "PAID", rawState: state || "UNKNOWN" };
  }
}

export function getPaymentProvider(method: "cod" | "safepay"): PaymentProvider {
  if (method === "safepay") return new SafepayProvider();
  return new CashOnDeliveryProvider();
}

export function verifySafepayWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = env.safepay.webhookSecret;
  if (!secret || !signatureHeader) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const normalizedSig = signatureHeader.trim().toLowerCase();
  return timingSafeEqualHex(expected.toLowerCase(), normalizedSig);
}

export async function processSafepayWebhook(params: {
  rawBody: string;
  signatureHeader: string | null;
}) {
  const sigValid = verifySafepayWebhookSignature(params.rawBody, params.signatureHeader);
  if (!sigValid) {
    throw new AppError("Invalid webhook signature", 401, "INVALID_WEBHOOK_SIGNATURE");
  }

  let payload: any;
  try {
    payload = JSON.parse(params.rawBody);
  } catch {
    throw new AppError("Malformed JSON webhook payload", 400, "INVALID_JSON");
  }

  const eventId = String(
    payload?.data?.notification?.tracker ||
      payload?.id ||
      payload?.event_id ||
      crypto.createHash("sha256").update(params.rawBody).digest("hex")
  );
  const eventType = String(payload?.type || payload?.event || "payment.notification");
  const tracker = String(
    payload?.data?.notification?.tracker || payload?.data?.tracker || payload?.tracker || ""
  );
  const state = String(
    payload?.data?.notification?.state || payload?.data?.state || payload?.state || ""
  ).toUpperCase();

  return withTransaction(async (conn) => {
    // Idempotency guard via unique (provider, event_id)
    try {
      await conn.execute(
        `INSERT INTO payment_webhooks (provider, event_id, event_type, signature_valid, payload_json, processed_status)
         VALUES ('safepay', ?, ?, 1, ?, 'received')`,
        [eventId, eventType, params.rawBody]
      );
    } catch (err: any) {
      if (err?.code === "ER_DUP_ENTRY") {
        return { status: "duplicate_ignored", eventId };
      }
      throw err;
    }

    if (!tracker) {
      await conn.execute(
        `UPDATE payment_webhooks SET processed_status = 'ignored', error_message = 'Missing tracker', processed_at = NOW()
         WHERE provider = 'safepay' AND event_id = ?`,
        [eventId]
      );
      return { status: "ignored_no_tracker", eventId };
    }

    const [[paymentRow]] = await conn.query<any[]>(
      `SELECT p.*, o.order_number, o.order_status
       FROM payments p
       INNER JOIN orders o ON o.id = p.order_id
       WHERE p.tracker_token = ? OR p.provider_reference = ?
       LIMIT 1
       FOR UPDATE`,
      [tracker, tracker]
    );

    if (!paymentRow) {
      await conn.execute(
        `UPDATE payment_webhooks SET processed_status = 'ignored', error_message = 'Payment record not found', processed_at = NOW()
         WHERE provider = 'safepay' AND event_id = ?`,
        [eventId]
      );
      return { status: "payment_not_found", eventId };
    }

    if (state === "PAID" || eventType === "payment.succeeded") {
      if (paymentRow.status !== "succeeded") {
        await conn.execute(
          "UPDATE payments SET status = 'succeeded', verified_at = NOW() WHERE id = ?",
          [paymentRow.id]
        );
        await conn.execute(
          `UPDATE orders
           SET payment_status = 'paid',
               order_status = CASE WHEN order_status = 'pending' THEN 'confirmed' ELSE order_status END,
               confirmed_at = COALESCE(confirmed_at, NOW())
           WHERE id = ?`,
          [paymentRow.order_id]
        );
        await commitReservedStockTx(conn, paymentRow.order_id, null);
      }
    } else if (state === "FAILED" || state === "CANCELLED" || eventType === "payment.failed") {
      if (paymentRow.status !== "succeeded") {
        await conn.execute("UPDATE payments SET status = 'failed' WHERE id = ?", [paymentRow.id]);
        await conn.execute(
          `UPDATE orders
           SET payment_status = 'failed',
               order_status = CASE WHEN order_status = 'pending' THEN 'cancelled' ELSE order_status END,
               cancelled_reason = 'Online payment failed',
               cancelled_at = COALESCE(cancelled_at, NOW())
           WHERE id = ?`,
          [paymentRow.order_id]
        );
        await releaseReservedStockTx(conn, paymentRow.order_id, "Online payment failed");
      }
    }

    await conn.execute(
      `UPDATE payment_webhooks SET processed_status = 'processed', processed_at = NOW()
       WHERE provider = 'safepay' AND event_id = ?`,
      [eventId]
    );

    return { status: "processed", eventId, orderId: paymentRow.order_id, state };
  });
}

export async function verifySafepayPaymentStatus(orderNumber: string) {
  const payment = await queryOne<any>(
    `SELECT p.*, o.id AS order_id, o.order_number, o.payment_status, o.order_status
     FROM payments p
     INNER JOIN orders o ON o.id = p.order_id
     WHERE o.order_number = ? AND p.provider = 'safepay'
     ORDER BY p.id DESC
     LIMIT 1`,
    [orderNumber]
  );
  if (!payment) throw new AppError("Safepay payment not found", 404, "PAYMENT_NOT_FOUND");
  if (payment.status === "succeeded") {
    return { paid: true, paymentStatus: "paid", orderStatus: payment.order_status };
  }
  if (!payment.tracker_token) {
    return { paid: false, paymentStatus: payment.payment_status, orderStatus: payment.order_status };
  }

  const provider = new SafepayProvider();
  const check = await provider.verifyTrackerServerSide(payment.tracker_token);
  if (check.paid) {
    await withTransaction(async (conn) => {
      await conn.execute("UPDATE payments SET status = 'succeeded', verified_at = NOW() WHERE id = ?", [
        payment.id,
      ]);
      await conn.execute(
        `UPDATE orders
         SET payment_status = 'paid',
             order_status = CASE WHEN order_status = 'pending' THEN 'confirmed' ELSE order_status END,
             confirmed_at = COALESCE(confirmed_at, NOW())
         WHERE id = ?`,
        [payment.order_id]
      );
      await commitReservedStockTx(conn, payment.order_id, null);
    });
    return { paid: true, paymentStatus: "paid", orderStatus: "confirmed" };
  }

  return { paid: false, paymentStatus: payment.payment_status, rawState: check.rawState };
}

export async function listPaymentTransactions(limit = 50) {
  return queryRows(
    `SELECT p.*, o.order_number, o.customer_name, o.customer_email, o.order_status
     FROM payments p
     INNER JOIN orders o ON o.id = p.order_id
     ORDER BY p.created_at DESC
     LIMIT ?`,
    [limit]
  );
}
