"use client";

import React, { useEffect, useState } from "react";
import { Check, Heart, ShoppingBag, Star } from "lucide-react";
import { ProductCard } from "@/components/store/ProductCard";
import { useStore } from "@/components/store/StoreContext";
import { formatCurrency } from "@/lib/format";

export function ProductDetailClient({
  product,
  currency,
}: {
  product: any;
  currency: string;
}) {
  const { addToCart, toggleWishlist, wishlistIds, showToast } = useStore();
  const [selectedImage, setSelectedImage] = useState(
    product.images?.[0]?.image_url || "/images/catalog/tee-black.svg"
  );

  const uniqueColors = Array.from(
    new Map(
      (product.variants ?? []).map((v: any) => [
        v.color_slug,
        { slug: v.color_slug, name: v.color_name, hex: v.hex_code },
      ])
    ).values()
  ) as Array<{ slug: string; name: string; hex: string }>;

  const [selectedColor, setSelectedColor] = useState<string>(uniqueColors[0]?.slug || "");
  const variantsForColor = (product.variants ?? []).filter(
    (v: any) => !selectedColor || v.color_slug === selectedColor
  );
  const [selectedVariantId, setSelectedVariantId] = useState<number>(
    variantsForColor.find((v: any) => Number(v.quantity_available) > 0)?.id ??
      variantsForColor[0]?.id ??
      0
  );
  const [qty, setQty] = useState(1);
  const [adding, setAdding] = useState(false);

  // Recently viewed in localStorage
  const [recentlyViewed, setRecentlyViewed] = useState<any[]>([]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("meh_recently_viewed");
      const list = raw ? (JSON.parse(raw) as any[]) : [];
      setRecentlyViewed(list.filter((p) => p.slug !== product.slug).slice(0, 4));
      const next = [
        {
          id: product.id,
          name: product.name,
          slug: product.slug,
          original_price: product.original_price,
          sale_price: product.sale_price,
          primary_image: product.images?.[0]?.image_url || null,
          fit_type: product.fit_type,
        },
        ...list.filter((p) => p.slug !== product.slug),
      ].slice(0, 8);
      localStorage.setItem("meh_recently_viewed", JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }, [product]);

  // Review state
  const [reviews, setReviews] = useState<any[]>(product.reviews ?? []);
  const [reviewerName, setReviewerName] = useState("");
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  function handleColorSelect(colorSlug: string) {
    setSelectedColor(colorSlug);
    const matching = (product.variants ?? []).filter((v: any) => v.color_slug === colorSlug);
    const firstAvailable = matching.find((v: any) => Number(v.quantity_available) > 0) ?? matching[0];
    if (firstAvailable) setSelectedVariantId(firstAvailable.id);
  }

  const activeVariant = (product.variants ?? []).find((v: any) => v.id === selectedVariantId);
  const stockAvailable = Number(activeVariant?.quantity_available ?? 0);
  const displayPrice =
    activeVariant?.price_override ?? product.sale_price ?? product.original_price;
  const hasSale =
    product.sale_price != null && Number(product.sale_price) < Number(product.original_price);
  const isWishlisted = wishlistIds.includes(product.id);

  async function handleAdd() {
    if (!activeVariant || stockAvailable <= 0) return;
    setAdding(true);
    try {
      await addToCart(activeVariant.id, qty);
    } finally {
      setAdding(false);
    }
  }

  async function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      const res = await fetch(`/api/products/${product.slug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewerName,
          rating,
          title: reviewTitle,
          comment: reviewComment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to post review", "error");
        return;
      }
      setReviews(data.product?.reviews ?? []);
      setReviewerName("");
      setReviewTitle("");
      setReviewComment("");
      showToast("Review published");
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
        {/* Gallery */}
        <div className="lg:col-span-7">
          <div className="aspect-[5/6] overflow-hidden bg-stone-100">
            <img
              src={selectedImage}
              alt={product.name}
              className="h-full w-full object-cover"
            />
          </div>
          {product.images && product.images.length > 1 && (
            <div className="mt-4 grid grid-cols-4 gap-3">
              {product.images.map((img: any) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedImage(img.image_url)}
                  className={`aspect-[5/6] overflow-hidden border ${
                    selectedImage === img.image_url ? "border-neutral-900" : "border-neutral-200"
                  }`}
                >
                  <img src={img.image_url} alt={img.alt_text || product.name} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Purchase Details */}
        <div className="lg:col-span-5">
          <p className="text-[11px] font-medium tracking-[0.2em] text-neutral-500 uppercase">
            {product.category_name || "Collection"} · SKU {activeVariant?.variant_sku || product.sku}
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-medium tracking-tight">
            {product.name}
          </h1>

          <div className="mt-4 flex items-center gap-3">
            <span className="text-2xl font-medium">
              {formatCurrency(Number(displayPrice), currency)}
            </span>
            {hasSale && (
              <span className="text-base text-neutral-400 line-through">
                {formatCurrency(Number(product.original_price), currency)}
              </span>
            )}
          </div>

          {product.rating_count > 0 && (
            <div className="mt-3 flex items-center gap-1.5 text-xs text-neutral-600">
              <Star className="h-3.5 w-3.5 fill-neutral-900 text-neutral-900" />
              <span>{Number(product.rating_avg).toFixed(1)}</span>
              <span>({product.rating_count} reviews)</span>
            </div>
          )}

          {product.short_description && (
            <p className="mt-5 text-sm leading-relaxed text-neutral-600">
              {product.short_description}
            </p>
          )}

          {/* Color Selector */}
          {uniqueColors.length > 0 && (
            <div className="mt-7">
              <p className="text-xs font-medium tracking-widest uppercase">
                Color:{" "}
                <span className="text-neutral-500">
                  {uniqueColors.find((c) => c.slug === selectedColor)?.name}
                </span>
              </p>
              <div className="mt-3 flex gap-2.5">
                {uniqueColors.map((c) => (
                  <button
                    key={c.slug}
                    type="button"
                    aria-label={c.name}
                    onClick={() => handleColorSelect(c.slug)}
                    className={`flex h-9 w-9 items-center justify-center rounded-full border-2 ${
                      selectedColor === c.slug ? "border-neutral-900" : "border-transparent"
                    }`}
                  >
                    <span
                      style={{ backgroundColor: c.hex }}
                      className="h-7 w-7 rounded-full border border-neutral-300"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Size Selector */}
          <div className="mt-7">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium tracking-widest uppercase">Select Size</p>
              <span className="text-xs text-neutral-500">
                {stockAvailable > 0 ? `${stockAvailable} in stock` : "Out of stock"}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {variantsForColor.map((v: any) => {
                const inStock = Number(v.quantity_available) > 0;
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={!inStock}
                    onClick={() => setSelectedVariantId(v.id)}
                    className={`border py-2.5 text-xs font-medium tracking-wider uppercase transition ${
                      selectedVariantId === v.id
                        ? "border-neutral-950 bg-neutral-950 text-white"
                        : inStock
                        ? "border-neutral-300 bg-white hover:border-neutral-900"
                        : "cursor-not-allowed border-neutral-200 bg-neutral-100 text-neutral-400 line-through"
                    }`}
                  >
                    {v.size_code}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity & Actions */}
          <div className="mt-8 flex gap-3">
            <input
              type="number"
              min={1}
              max={Math.max(1, stockAvailable)}
              value={qty}
              onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
              aria-label="Quantity"
              className="w-20 border border-neutral-300 bg-white px-3 py-3 text-center text-sm"
            />
            <button
              type="button"
              disabled={adding || stockAvailable <= 0}
              onClick={handleAdd}
              className="flex flex-1 items-center justify-center gap-2 bg-neutral-950 px-6 py-3.5 text-xs font-medium tracking-[0.2em] text-white uppercase transition hover:bg-neutral-800 disabled:bg-neutral-300"
            >
              <ShoppingBag className="h-4 w-4" />
              {stockAvailable <= 0 ? "Out of Stock" : adding ? "Adding..." : "Add to Bag"}
            </button>
            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              aria-label="Toggle wishlist"
              className="border border-neutral-300 bg-white px-4 hover:border-neutral-900"
            >
              <Heart className={`h-4 w-4 ${isWishlisted ? "fill-neutral-900" : ""}`} />
            </button>
          </div>

          {/* Description & Specs */}
          <div className="mt-10 space-y-6 border-t border-neutral-200 pt-8 text-sm">
            {product.description && (
              <div>
                <h2 className="text-xs font-semibold tracking-widest uppercase">Design Notes</h2>
                <p className="mt-2 leading-relaxed text-neutral-600">{product.description}</p>
              </div>
            )}
            {product.fabric_care && (
              <div>
                <h2 className="text-xs font-semibold tracking-widest uppercase">Fabric & Care</h2>
                <p className="mt-2 text-neutral-600">{product.fabric_care}</p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 border border-neutral-200 bg-white p-4 text-xs">
              <div>
                <p className="text-neutral-400 uppercase">Fit</p>
                <p className="mt-0.5 font-medium">{product.fit_type || "Standard"}</p>
              </div>
              <div>
                <p className="text-neutral-400 uppercase">Payment</p>
                <p className="mt-0.5 font-medium">COD & Safepay Online</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Reviews */}
      <section className="mt-20 border-t border-neutral-200 pt-14">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="font-editorial text-3xl font-medium">Client Reviews</h2>
            <p className="mt-2 text-sm text-neutral-600">
              Share your experience with fit, fabric, and tailoring.
            </p>
            <form onSubmit={handleReviewSubmit} className="mt-6 space-y-4 border border-neutral-200 bg-white p-6">
              <div>
                <label className="block text-xs font-medium uppercase">Your Name</label>
                <input
                  required
                  value={reviewerName}
                  onChange={(e) => setReviewerName(e.target.value)}
                  className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium uppercase">Rating</label>
                <select
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
                >
                  <option value={5}>5 — Exceptional</option>
                  <option value={4}>4 — Very Good</option>
                  <option value={3}>3 — Good</option>
                  <option value={2}>2 — Fair</option>
                  <option value={1}>1 — Poor</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium uppercase">Headline</label>
                <input
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium uppercase">Review</label>
                <textarea
                  required
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submittingReview}
                className="w-full bg-neutral-950 py-3 text-xs tracking-widest text-white uppercase"
              >
                {submittingReview ? "Submitting..." : "Post Review"}
              </button>
            </form>
          </div>

          <div className="space-y-4 lg:col-span-7">
            {reviews.length === 0 ? (
              <p className="text-sm text-neutral-500">No reviews yet. Be the first to review this piece.</p>
            ) : (
              reviews.map((r) => (
                <div key={r.id} className="border border-neutral-200 bg-white p-6">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{r.reviewer_name}</span>
                      {Boolean(r.is_verified_purchase) && (
                        <span className="inline-flex items-center gap-1 bg-stone-100 px-2 py-0.5 text-[10px] uppercase">
                          <Check className="h-3 w-3" /> Verified Buyer
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-medium">{r.rating} / 5 ★</span>
                  </div>
                  {r.title && <p className="mt-2 font-medium">{r.title}</p>}
                  <p className="mt-1.5 text-sm text-neutral-600">{r.comment}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Related Products */}
      {product.relatedProducts && product.relatedProducts.length > 0 && (
        <section className="mt-20 border-t border-neutral-200 pt-14">
          <h2 className="font-editorial text-3xl font-medium">Pair With</h2>
          <div className="mt-8 grid grid-cols-2 gap-6 lg:grid-cols-4">
            {product.relatedProducts.map((p: any) => (
              <ProductCard key={p.id} product={p} currency={currency} />
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed */}
      {recentlyViewed.length > 0 && (
        <section className="mt-16 border-t border-neutral-200 pt-14">
          <h2 className="font-editorial text-3xl font-medium">Recently Viewed</h2>
          <div className="mt-8 grid grid-cols-2 gap-6 lg:grid-cols-4">
            {recentlyViewed.map((p: any) => (
              <ProductCard key={p.slug} product={p} currency={currency} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
