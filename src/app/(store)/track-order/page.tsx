"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PackageCheck, Truck } from "lucide-react";
import { formatCurrency } from "@/lib/format";

function TrackOrderInner() {
  const sp = useSearchParams();
  const initialOrder = sp.get("order") || "";
  const isPaymentReturn = sp.get("payment") === "return";

  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [email, setEmail] = useState("");
  const [order, setOrder] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const lookup = useCallback(async (ord: string, em: string) => {
    if (!ord.trim()) return;
    setLoading(true);
    setError("");
    try {
      if (isPaymentReturn) {
        await fetch(`/api/payments/safepay/verify?orderNumber=${encodeURIComponent(ord.trim())}`).catch(
          () => undefined
        );
      }
      const qs = new URLSearchParams({ orderNumber: ord.trim() });
      if (em.trim()) qs.set("email", em.trim());
      const res = await fetch(`/api/orders/track?${qs.toString()}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setOrder(null);
        setError(data.error || "Order not found");
      } else {
        setOrder(data.order);
      }
    } finally {
      setLoading(false);
    }
  }, [isPaymentReturn]);

  useEffect(() => {
    if (initialOrder) {
      lookup(initialOrder, "");
    }
  }, [initialOrder, lookup]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="border-b border-neutral-200 pb-6">
        <h1 className="font-editorial text-4xl font-medium">Order Tracking</h1>
        <p className="mt-2 text-sm text-neutral-600">
          Enter your order number and checkout email to verify and inspect live delivery status.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          lookup(orderNumber, email);
        }}
        className="mt-8 grid grid-cols-1 gap-3 border border-neutral-200 bg-white p-6 sm:grid-cols-12"
      >
        <input
          required
          value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value)}
          placeholder="Order Number (e.g. MEH-123456-AB)"
          className="border border-neutral-300 px-3 py-2.5 text-sm sm:col-span-5"
        />
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Checkout Email (required if signed out)"
          className="border border-neutral-300 px-3 py-2.5 text-sm sm:col-span-5"
        />
        <button
          type="submit"
          disabled={loading}
          className="bg-neutral-950 px-5 py-2.5 text-xs font-medium tracking-widest text-white uppercase sm:col-span-2"
        >
          {loading ? "..." : "Track"}
        </button>
      </form>

      {error && (
        <div className="mt-6 border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          {error}
        </div>
      )}

      {order && (
        <div className="mt-8 space-y-6 border border-neutral-200 bg-white p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-5">
            <div>
              <p className="text-xs tracking-widest text-neutral-500 uppercase">Order Reference</p>
              <h2 className="font-editorial text-3xl font-medium">{order.order_number}</h2>
            </div>
            <div className="flex gap-3 text-xs uppercase">
              <span className="border border-neutral-900 px-3 py-1.5 font-semibold">
                Order: {order.order_status}
              </span>
              <span className="border border-neutral-300 px-3 py-1.5">
                Payment: {order.payment_status} ({order.payment_method})
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <h3 className="flex items-center gap-2 text-xs font-semibold tracking-widest uppercase">
                <Truck className="h-4 w-4" /> Shipping & Courier
              </h3>
              <p className="mt-2 text-sm text-neutral-700">
                Courier: {order.courier_name || "Standard Pakistan Courier"}
              </p>
              <p className="text-sm text-neutral-700">
                Tracking #: {order.tracking_number || "Pending dispatch assignment"}
              </p>
              <p className="mt-1 text-xs text-neutral-500">
                Destination: {order.shipping_address}, {order.shipping_city}
              </p>
            </div>

            <div>
              <h3 className="flex items-center gap-2 text-xs font-semibold tracking-widest uppercase">
                <PackageCheck className="h-4 w-4" /> Financial Summary
              </h3>
              <div className="mt-2 space-y-1 text-sm">
                <div className="flex justify-between text-neutral-600">
                  <span>Subtotal</span>
                  <span>{formatCurrency(Number(order.subtotal), order.currency)}</span>
                </div>
                {Number(order.discount_total) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span>-{formatCurrency(Number(order.discount_total), order.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-neutral-600">
                  <span>Shipping</span>
                  <span>{formatCurrency(Number(order.shipping_charge), order.currency)}</span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Total</span>
                  <span>{formatCurrency(Number(order.grand_total), order.currency)}</span>
                </div>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-widest uppercase">Items</h3>
            <div className="mt-3 divide-y divide-neutral-100 border-t border-neutral-200">
              {(order.items ?? []).map((item: any) => (
                <div key={item.id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <p className="font-medium">{item.product_name}</p>
                    <p className="text-xs text-neutral-500">
                      {item.color_name} · {item.size_label} · Qty {item.quantity}
                    </p>
                  </div>
                  <span className="font-medium">
                    {formatCurrency(Number(item.line_total), order.currency)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TrackOrderPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm">Loading tracking...</div>}>
      <TrackOrderInner />
    </Suspense>
  );
}
