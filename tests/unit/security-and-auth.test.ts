import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { formatCurrency, roundMoney, safeJsonParse, slugify } from "@/lib/format";
import {
  checkRateLimit,
  hashPassword,
  hashToken,
  timingSafeEqualHex,
  validateImageBuffer,
  verifyPassword,
} from "@/lib/security";
import { verifySafepayWebhookSignature } from "@/services/payment.service";

describe("Security, Crypto & Formatting Utilities", () => {
  it("hashes and verifies passwords with scrypt", async () => {
    const hash = await hashPassword("MySecurePass!2026");
    expect(hash.startsWith("scrypt:")).toBe(true);
    expect(await verifyPassword("MySecurePass!2026", hash)).toBe(true);
    expect(await verifyPassword("WrongPassword", hash)).toBe(false);
  });

  it("produces deterministic HMAC token hashes and timing-safe hex comparison", () => {
    const a = hashToken("session-token-123");
    const b = hashToken("session-token-123");
    const c = hashToken("session-token-999");
    expect(a).toBe(b);
    expect(timingSafeEqualHex(a, b)).toBe(true);
    expect(timingSafeEqualHex(a, c)).toBe(false);
  });

  it("validates image magic bytes and rejects spoofed files", () => {
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    expect(validateImageBuffer(validPng, "image/png").valid).toBe(true);

    const fakePng = Buffer.from("<script>alert(1)</script>", "utf8");
    expect(validateImageBuffer(fakePng, "image/png").valid).toBe(false);
    expect(validateImageBuffer(validPng, "application/javascript").valid).toBe(false);
  });

  it("enforces rate limiting per key", () => {
    const key = `test-rl-${Date.now()}`;
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(false);
  });

  it("formats PKR currency, slugs, and rounds money accurately", () => {
    expect(formatCurrency(4500, "PKR")).toBe("Rs. 4,500");
    expect(slugify("Desert Linen Camp Shirt!")).toBe("desert-linen-camp-shirt");
    expect(roundMoney(10.005)).toBe(10.01);
    expect(safeJsonParse('{"a":1}', {})).toEqual({ a: 1 });
    expect(safeJsonParse("not-json", { fallback: true })).toEqual({ fallback: true });
  });

  it("verifies Safepay HMAC-SHA256 webhook signatures strictly", () => {
    const prev = process.env.SAFEPAY_WEBHOOK_SECRET;
    // Note: env module caches at import time; test the helper directly when secret is set or unset
    if (!process.env.SAFEPAY_WEBHOOK_SECRET) {
      expect(verifySafepayWebhookSignature('{"test":1}', "deadbeef")).toBe(false);
    } else {
      const body = '{"event":"payment.succeeded"}';
      const sig = crypto
        .createHmac("sha256", process.env.SAFEPAY_WEBHOOK_SECRET)
        .update(body, "utf8")
        .digest("hex");
      expect(verifySafepayWebhookSignature(body, sig)).toBe(true);
      expect(verifySafepayWebhookSignature(body + "x", sig)).toBe(false);
    }
    if (prev !== undefined) process.env.SAFEPAY_WEBHOOK_SECRET = prev;
  });
});
