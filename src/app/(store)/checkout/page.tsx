"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import { useStore } from "@/components/store/StoreContext";
import { formatCurrency } from "@/lib/format";

export default function CheckoutPage() {
  const router = useRouter();
  const { cart, refreshCart, applyCoupon, showToast } = useStore();
  const [cities, setCities] = useState<string[]>([
    "Karachi",
    "Lahore",
    "Islamabad",
    "Rawalpindi",
    "Faisalabad",
    "Multan",
    "Peshawar",
    "Quetta",
  ]);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [shippingCity, setShippingCity] = useState("Karachi");
  const [shippingAddress, setShippingAddress] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "safepay">("cod");
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<any>(null);
  const [idempotencyKey] = useState(() => `chk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  useEffect(() => {
    fetch("/api/shipping/cities")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.cities) && d.cities.length > 0) setCities(d.cities);
      })
      .catch(() => undefined);

    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.user) {
          setCustomerName(d.user.fullName || "");
          setCustomerEmail(d.user.email || "");
          setCustomerPhone(d.user.phone || "");
        }
        const defAddr = d.addresses?.[0];
        if (defAddr) {
          setShippingCity(defAddr.city || "Karachi");
          setShippingAddress(defAddr.address_line1 || "");
          setPostalCode(defAddr.postal_code || "");
          refreshCart(defAddr.city || "Karachi");
        }
      })
      .catch(() => undefined);
  }, [refreshCart]);

  function handleCityChange(nextCity: string) {
    setShippingCity(nextCity);
    refreshCart(nextCity);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!cart || cart.items.length === 0) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone,
          shippingCity,
          shippingAddress,
          postalCode,
          orderNotes,
          couponCode: cart.couponApplied || couponInput || null,
          paymentMethod,
          idempotencyKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Checkout failed", "error");
        return;
      }

      if (data.paymentCheckoutUrl) {
        window.location.href = data.paymentCheckoutUrl;
        return;
      }

      setConfirmedOrder(data.order);
      await refreshCart();
      showToast("Order placed successfully");
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmedOrder) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-700" />
        <p className="mt-4 text-xs tracking-[0.2em] text-neutral-500 uppercase">Order Confirmed</p>
        <h1 className="font-editorial mt-2 text-4xl font-medium">
          Thank you, {confirmedOrder.customer_name}
        </h1>
        <p className="mt-3 text-sm text-neutral-600">
          Your order <span className="font-semibold text-neutral-900">{confirmedOrder.order_number}</span> has been placed for{" "}
          <span className="font-semibold text-neutral-900">
            {formatCurrency(Number(confirmedOrder.grand_total), confirmedOrder.currency)}
          </span>
          .
        </p>
        <div className="mt-8 flex justify-center gap-4">
          <Link
            href={`/track-order?order=${confirmedOrder.order_number}`}
            className="bg-neutral-950 px-7 py-3 text-xs tracking-widest text-white uppercase"
          >
            Track Order
          </Link>
          <button
            type="button"
            onClick={() => router.push("/shop")}
            className="border border-neutral-900 px-7 py-3 text-xs tracking-widest uppercase"
          >
            Continue Shopping
          </button>
        </div>
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-editorial text-4xl font-medium">Checkout</h1>
        <p className="mt-3 text-sm text-neutral-500">Your shopping bag is empty.</p>
        <Link
          href="/shop"
          className="mt-6 inline-block bg-neutral-950 px-7 py-3 text-xs tracking-widest text-white uppercase"
        >
          Shop Collection
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8 flex items-center justify-between border-b border-neutral-200 pb-5">
        <h1 className="font-editorial text-4xl font-medium">Secure Checkout</h1>
        <span className="inline-flex items-center gap-1.5 text-xs text-neutral-500">
          <Lock className="h-3.5 w-3.5" /> Server-Verified Pricing & Inventory
        </span>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-12 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-7">
          <section className="border border-neutral-200 bg-white p-6 sm:p-8">
            <h2 className="font-editorial text-2xl font-medium">Delivery Details (Pakistan)</h2>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium uppercase">Full Name *</label>
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="mt-1 w-full border border-neutral-300 px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium uppercase">Email Address *</label>
                <input
                  required
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="mt-1 w-full border border-neutral-300 px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium uppercase">Phone Number *</label>
                <input
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+92 3XX XXXXXXX"
                  className="mt-1 w-full border border-neutral-300 px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium uppercase">City *</label>
                <select
                  value={shippingCity}
                  onChange={(e) => handleCityChange(e.target.value)}
                  className="mt-1 w-full border border-neutral-300 bg-white px-3 py-2.5 text-sm"
                >
                  {cities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium uppercase">Postal Code</label>
                <input
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  className="mt-1 w-full border border-neutral-300 px-3 py-2.5 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium uppercase">Complete Shipping Address *</label>
                <textarea
                  required
                  rows={2}
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="House/Apartment, Street, Sector/Block, Landmark"
                  className="mt-1 w-full border border-neutral-300 px-3 py-2.5 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium uppercase">Order Notes (Optional)</label>
                <input
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Delivery timing instructions..."
                  className="mt-1 w-full border border-neutral-300 px-3 py-2.5 text-sm"
                />
              </div>
            </div>
          </section>

          <section className="border border-neutral-200 bg-white p-6 sm:p-8">
            <h2 className="font-editorial text-2xl font-medium">Payment Method</h2>
            <div className="mt-5 space-y-3">
              <label className="flex cursor-pointer items-start gap-3 border border-neutral-300 p-4 hover:border-neutral-900">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === "cod"}
                  onChange={() => setPaymentMethod("cod")}
                  disabled={!cart.shipping.codAvailable}
                  className="mt-1"
                />
                <div>
                  <p className="text-sm font-medium">Cash on Delivery (COD)</p>
                  <p className="text-xs text-neutral-500">
                    Pay in cash upon delivery ({cart.shipping.estimatedDays}).
                  </p>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-3 border border-neutral-300 p-4 hover:border-neutral-900">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === "safepay"}
                  onChange={() => setPaymentMethod("safepay")}
                  className="mt-1"
                />
                <div>
                  <p className="text-sm font-medium">Online Payment via Safepay (Cards / Wallets)</p>
                  <p className="text-xs text-neutral-500">
                    Redirects to Safepay hosted checkout. Verified server-side via signed webhooks.
                  </p>
                </div>
              </label>
            </div>
          </section>
        </div>

        <div className="lg:col-span-5">
          <div className="border border-neutral-200 bg-white p-6 sm:p-8">
            <h2 className="font-editorial text-2xl font-medium">Order Summary</h2>
            <div className="mt-5 divide-y divide-neutral-100">
              {cart.items.map((item) => (
                <div key={item.variant_id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <p className="font-medium">
                      {item.product_name} × {item.quantity}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {item.color_name} · {item.size_code}
                    </p>
                  </div>
                  <span className="font-medium">
                    {formatCurrency(item.lineTotal, cart.currency)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 flex gap-2 border-t border-neutral-200 pt-4">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="Promo / Coupon code"
                className="flex-1 border border-neutral-300 px-3 py-2 text-xs uppercase"
              />
              <button
                type="button"
                onClick={() => applyCoupon(couponInput)}
                className="border border-neutral-900 px-4 py-2 text-xs uppercase hover:bg-neutral-900 hover:text-white"
              >
                Apply
              </button>
            </div>

            <div className="mt-5 space-y-2 border-t border-neutral-200 pt-4 text-sm">
              <div className="flex justify-between text-neutral-600">
                <span>Subtotal</span>
                <span>{formatCurrency(cart.subtotal, cart.currency)}</span>
              </div>
              {cart.discountTotal > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount {cart.couponApplied ? `(${cart.couponApplied})` : ""}</span>
                  <span>-{formatCurrency(cart.discountTotal, cart.currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-neutral-600">
                <span>Shipping ({shippingCity})</span>
                <span>
                  {cart.shipping.isFreeShipping
                    ? "FREE"
                    : formatCurrency(cart.shipping.charge, cart.currency)}
                </span>
              </div>
              {cart.taxTotal > 0 && (
                <div className="flex justify-between text-neutral-600">
                  <span>Tax</span>
                  <span>{formatCurrency(cart.taxTotal, cart.currency)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-neutral-200 pt-3 text-lg font-semibold">
                <span>Total Payable</span>
                <span>{formatCurrency(cart.grandTotal, cart.currency)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-6 w-full bg-neutral-950 py-4 text-xs font-medium tracking-[0.2em] text-white uppercase transition hover:bg-neutral-800 disabled:opacity-50"
            >
              {submitting
                ? "Processing..."
                : paymentMethod === "safepay"
                ? "Continue to Safepay"
                : "Place COD Order"}
            </button>

            <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-neutral-500">
              <ShieldCheck className="h-3.5 w-3.5" /> Totals & stock verified atomically on server
            </p>
          </div>
        </div>
      </form>
    </div>
  );
}
