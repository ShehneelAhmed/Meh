"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ProductCard } from "@/components/store/ProductCard";
import { useStore } from "@/components/store/StoreContext";

export default function WishlistPage() {
  const { wishlistIds } = useStore();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/wishlist", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (active) setItems(d.items ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [wishlistIds.length]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="border-b border-neutral-200 pb-6">
        <h1 className="font-editorial text-4xl font-medium">Saved Wishlist</h1>
        <p className="mt-2 text-sm text-neutral-600">{items.length} curated pieces</p>
      </div>

      {loading ? (
        <p className="py-16 text-sm text-neutral-500">Loading saved items...</p>
      ) : items.length === 0 ? (
        <div className="py-20 text-center">
          <p className="font-editorial text-2xl">Your wishlist is empty.</p>
          <Link
            href="/shop"
            className="mt-5 inline-block bg-neutral-950 px-7 py-3 text-xs tracking-widest text-white uppercase"
          >
            Browse Catalog
          </Link>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-2 gap-6 lg:grid-cols-4">
          {items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
