"use client";

import React from "react";
import Link from "next/link";
import { Heart } from "lucide-react";
import { useStore } from "@/components/store/StoreContext";
import { formatCurrency } from "@/lib/format";

export function ProductCard({
  product,
  currency = "PKR",
}: {
  product: {
    id: number;
    name: string;
    slug: string;
    original_price: number;
    sale_price: number | null;
    primary_image: string | null;
    fit_type?: string | null;
    is_new_arrival?: number;
    total_stock?: number;
    variants?: Array<{
      color_name: string;
      hex_code: string;
    }>;
  };
  currency?: string;
}) {
  const { wishlistIds, toggleWishlist } = useStore();
  const isWishlisted = wishlistIds.includes(product.id);
  const price = product.sale_price ?? product.original_price;
  const hasSale = product.sale_price != null && Number(product.sale_price) < Number(product.original_price);
  const soldOut = Number(product.total_stock ?? 1) <= 0;

  // Deduplicate color swatches
  const uniqueColors = Array.from(
    new Map((product.variants ?? []).map((v) => [v.color_name, v.hex_code])).entries()
  );

  return (
    <div className="group flex flex-col">
      <div className="relative aspect-[5/6] overflow-hidden bg-stone-100">
        <Link href={`/product/${product.slug}`} className="block h-full w-full">
          <img
            src={product.primary_image || "/images/catalog/tee-black.svg"}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.03]"
          />
        </Link>

        <div className="absolute top-3 left-3 flex flex-col gap-1.5">
          {soldOut && (
            <span className="bg-neutral-900/90 px-2.5 py-1 text-[10px] tracking-[0.18em] text-white uppercase">
              Sold Out
            </span>
          )}
          {!soldOut && hasSale && (
            <span className="bg-neutral-900 px-2.5 py-1 text-[10px] tracking-[0.18em] text-white uppercase">
              Sale
            </span>
          )}
          {!soldOut && !hasSale && Boolean(product.is_new_arrival) && (
            <span className="bg-white/90 px-2.5 py-1 text-[10px] tracking-[0.18em] text-neutral-900 uppercase">
              New
            </span>
          )}
        </div>

        <button
          type="button"
          aria-label={isWishlisted ? "Remove from wishlist" : "Add to wishlist"}
          onClick={() => toggleWishlist(product.id)}
          className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center bg-white/85 text-neutral-900 backdrop-blur-sm transition hover:bg-white"
        >
          <Heart className={`h-4 w-4 ${isWishlisted ? "fill-neutral-900" : ""}`} />
        </button>
      </div>

      <div className="mt-3.5 flex flex-1 flex-col justify-between gap-1.5">
        <div>
          <Link
            href={`/product/${product.slug}`}
            className="block text-sm font-medium tracking-tight hover:underline"
          >
            {product.name}
          </Link>
          {product.fit_type && (
            <p className="mt-0.5 text-xs text-neutral-500">{product.fit_type}</p>
          )}
        </div>

        <div className="mt-1 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-medium">{formatCurrency(Number(price), currency)}</span>
            {hasSale && (
              <span className="text-xs text-neutral-400 line-through">
                {formatCurrency(Number(product.original_price), currency)}
              </span>
            )}
          </div>

          {uniqueColors.length > 0 && (
            <div className="flex items-center gap-1">
              {uniqueColors.slice(0, 4).map(([name, hex]) => (
                <span
                  key={name}
                  title={name}
                  style={{ backgroundColor: hex }}
                  className="h-3 w-3 rounded-full border border-neutral-300"
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
