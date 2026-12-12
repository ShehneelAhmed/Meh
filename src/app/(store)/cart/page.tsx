"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useStore } from "@/components/store/StoreContext";
import { formatCurrency } from "@/lib/format";

export default function CartPage() {
  const { cart, updateCartQty, applyCoupon } = useStore();
  const [couponInput, setCouponInput] = useState("");

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <h1 className="font-editorial border-b border-neutral-200 pb-6 text-4xl font-medium">
        Shopping Bag
      </h1>

      {!cart || cart.items.length === 0 ? (
        <div className="py-20 text-center">
          <p className="font-editorial text-2xl">Your shopping bag is currently empty.</p>
          <Link
            href="/shop"
            className="mt-5 inline-block bg-neutral-950 px-8 py-3.5 text-xs tracking-widest text-white uppercase"
          >
            Continue Shopping
          </Link>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            {cart.items.map((item) => (
              <div
                key={item.variant_id}
                className="flex gap-5 border-b border-neutral-200 pb-6"
              >
                <img
                  src={item.image_url || "/images/catalog/tee-black.svg"}
                  alt={item.product_name}
                  className="h-32 w-24 bg-stone-100 object-cover"
                />
                <div className="flex flex-1 flex-col justify-between">
                  <div className="flex justify-between gap-4">
                    <div>
                      <Link
                        href={`/product/${item.product_slug}`}
                        className="text-base font-medium hover:underline"
                      >
                        {item.product_name}
                      </Link>
                      <p className="mt-1 text-xs text-neutral-500">
                        Color: {item.color_name} · Size: {item.size_code} · SKU {item.variant_sku}
                      </p>
                      <p className="mt-1 text-xs text-neutral-500">
                        Unit: {formatCurrency(item.unitPrice, cart.currency)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.variant_id, 0)}
                      className="text-neutral-400 hover:text-red-600"
                      aria-label="Remove item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-4">
                    <div className="flex items-center border border-neutral-300 bg-white">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.variant_id, item.quantity - 1)}
                        className="px-3 py-1.5 hover:bg-neutral-100"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="px-4 text-xs font-medium">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.variant_id, item.quantity + 1)}
                        className="px-3 py-1.5 hover:bg-neutral-100"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="text-base font-medium">
                      {formatCurrency(item.lineTotal, cart.currency)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-4">
            <div className="border border-neutral-200 bg-white p-7">
              <h2 className="font-editorial text-2xl font-medium">Order Summary</h2>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  applyCoupon(couponInput);
                }}
                className="mt-5 flex gap-2"
              >
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Coupon code (e.g. WELCOME10)"
                  className="flex-1 border border-neutral-300 px-3 py-2 text-xs uppercase"
                />
                <button
                  type="submit"
                  className="border border-neutral-900 px-4 py-2 text-xs font-medium tracking-wider uppercase hover:bg-neutral-900 hover:text-white"
                >
                  Apply
                </button>
              </form>

              {cart.couponApplied && (
                <div className="mt-2 flex items-center justify-between text-xs text-emerald-700">
                  <span>Applied: {cart.couponApplied}</span>
                  <button
                    type="button"
                    onClick={() => applyCoupon(null)}
                    className="underline"
                  >
                    Remove
                  </button>
                </div>
              )}

              <div className="mt-6 space-y-2.5 border-t border-neutral-200 pt-5 text-sm">
                <div className="flex justify-between text-neutral-600">
                  <span>Subtotal</span>
                  <span>{formatCurrency(cart.subtotal, cart.currency)}</span>
                </div>
                {cart.discountTotal > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span>-{formatCurrency(cart.discountTotal, cart.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-neutral-600">
                  <span>Shipping ({cart.shipping.city})</span>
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
                <div className="flex justify-between border-t border-neutral-200 pt-3 text-base font-semibold">
                  <span>Payable Total</span>
                  <span>{formatCurrency(cart.grandTotal, cart.currency)}</span>
                </div>
              </div>

              <Link
                href="/checkout"
                className="mt-6 block w-full bg-neutral-950 py-3.5 text-center text-xs font-medium tracking-[0.2em] text-white uppercase hover:bg-neutral-800"
              >
                Proceed to Checkout
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
