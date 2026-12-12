"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatCurrency } from "@/lib/format";

export default function OrderHistoryPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/orders/track", { cache: "no-store" })
      .then((res) => {
        if (res.status === 400 || res.status === 401) {
          router.push("/login");
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (data?.orders) setOrders(data.orders);
      })
      .finally(() => setLoading(false));
  }, [router]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between border-b border-neutral-200 pb-6">
        <h1 className="font-editorial text-4xl font-medium">Order History</h1>
        <Link href="/account" className="text-xs uppercase underline">
          Back to Account
        </Link>
      </div>

      {loading ? (
        <p className="py-16 text-sm text-neutral-500">Loading your orders...</p>
      ) : orders.length === 0 ? (
        <div className="py-20 text-center">
          <p className="font-editorial text-2xl">You have not placed any orders yet.</p>
          <Link
            href="/shop"
            className="mt-5 inline-block bg-neutral-950 px-7 py-3 text-xs tracking-widest text-white uppercase"
          >
            Start Shopping
          </Link>
        </div>
      ) : (
        <div className="mt-8 space-y-4">
          {orders.map((o) => (
            <div
              key={o.id}
              className="flex flex-wrap items-center justify-between gap-4 border border-neutral-200 bg-white p-6"
            >
              <div>
                <p className="text-base font-semibold">{o.order_number}</p>
                <p className="mt-1 text-xs text-neutral-500">
                  Placed {new Date(o.created_at).toLocaleString()} · {o.item_count} item(s) ·{" "}
                  {o.shipping_city}
                </p>
              </div>
              <div className="flex items-center gap-6">
                <div className="text-right text-xs uppercase">
                  <p className="font-semibold">{o.order_status}</p>
                  <p className="text-neutral-500">
                    {o.payment_method} · {o.payment_status}
                  </p>
                </div>
                <p className="text-base font-medium">
                  {formatCurrency(Number(o.grand_total), o.currency)}
                </p>
                <Link
                  href={`/track-order?order=${o.order_number}`}
                  className="border border-neutral-900 px-4 py-2 text-xs tracking-wider uppercase hover:bg-neutral-900 hover:text-white"
                >
                  Details
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
