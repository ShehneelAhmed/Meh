"use client";

import React, { useEffect, useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { ProductCard } from "@/components/store/ProductCard";

interface CatalogBrowserProps {
  title: string;
  subtitle?: string;
  initialSegment?: "men" | "women" | "kids";
  initialFlags?: {
    featured?: boolean;
    newArrival?: boolean;
    bestSeller?: boolean;
    trending?: boolean;
  };
  initialCategory?: string;
  initialCollection?: string;
  initialQuery?: string;
  currency?: string;
}

export function CatalogBrowser({
  title,
  subtitle,
  initialSegment,
  initialFlags,
  initialCategory,
  initialCollection,
  initialQuery = "",
  currency = "PKR",
}: CatalogBrowserProps) {
  const [items, setItems] = useState<any[]>([]);
  const [metadata, setMetadata] = useState<{ sizes: any[]; colors: any[]; categories: any[] }>({
    sizes: [],
    colors: [],
    categories: [],
  });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory || "");
  const [size, setSize] = useState("");
  const [color, setColor] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState("newest");
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const sp = new URLSearchParams();
        if (query.trim()) sp.set("q", query.trim());
        if (category) sp.set("category", category);
        if (initialCollection) sp.set("collection", initialCollection);
        if (initialSegment) sp.set("segment", initialSegment);
        if (initialFlags?.featured) sp.set("featured", "1");
        if (initialFlags?.newArrival) sp.set("newArrival", "1");
        if (initialFlags?.bestSeller) sp.set("bestSeller", "1");
        if (initialFlags?.trending) sp.set("trending", "1");
        if (size) sp.set("size", size);
        if (color) sp.set("color", color);
        if (maxPrice) sp.set("maxPrice", maxPrice);
        sp.set("sort", sort);
        sp.set("page", String(page));
        sp.set("limit", "12");

        const res = await fetch(`/api/products?${sp.toString()}`, { cache: "no-store" });
        if (res.ok && active) {
          const data = await res.json();
          setItems(data.items ?? []);
          setTotal(data.total ?? 0);
          setTotalPages(data.totalPages ?? 1);
          if (data.metadata) setMetadata(data.metadata);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [
    query,
    category,
    initialCollection,
    initialSegment,
    initialFlags?.featured,
    initialFlags?.newArrival,
    initialFlags?.bestSeller,
    initialFlags?.trending,
    size,
    color,
    maxPrice,
    sort,
    page,
  ]);

  function clearFilters() {
    setQuery("");
    setCategory(initialCategory || "");
    setSize("");
    setColor("");
    setMaxPrice("");
    setSort("newest");
    setPage(1);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="border-b border-neutral-200 pb-8">
        <h1 className="font-editorial text-4xl font-medium tracking-tight sm:text-5xl">
          {title}
        </h1>
        {subtitle && <p className="mt-2 max-w-2xl text-sm text-neutral-600">{subtitle}</p>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 py-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setFiltersOpen((p) => !p)}
            className="inline-flex items-center gap-2 border border-neutral-300 bg-white px-4 py-2 text-xs font-medium tracking-widest uppercase hover:border-neutral-900"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters
          </button>
          <span className="text-xs text-neutral-500">{total} pieces</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by keyword..."
            className="border border-neutral-300 bg-white px-3 py-2 text-xs focus:border-neutral-900 focus:outline-none"
          />
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="border border-neutral-300 bg-white px-3 py-2 text-xs tracking-wider uppercase focus:border-neutral-900 focus:outline-none"
          >
            <option value="newest">Sort: Newest</option>
            <option value="popularity">Sort: Popularity</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {filtersOpen && (
        <div className="mb-8 grid grid-cols-1 gap-4 border border-neutral-200 bg-white p-6 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="block text-[11px] font-medium tracking-widest text-neutral-500 uppercase">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="mt-2 w-full border border-neutral-300 px-3 py-2 text-xs"
            >
              <option value="">All Categories</option>
              {metadata.categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium tracking-widest text-neutral-500 uppercase">
              Size
            </label>
            <select
              value={size}
              onChange={(e) => {
                setSize(e.target.value);
                setPage(1);
              }}
              className="mt-2 w-full border border-neutral-300 px-3 py-2 text-xs"
            >
              <option value="">Any Size</option>
              {metadata.sizes.map((s) => (
                <option key={s.id} value={s.code}>
                  {s.code} — {s.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium tracking-widest text-neutral-500 uppercase">
              Color
            </label>
            <select
              value={color}
              onChange={(e) => {
                setColor(e.target.value);
                setPage(1);
              }}
              className="mt-2 w-full border border-neutral-300 px-3 py-2 text-xs"
            >
              <option value="">All Colors</option>
              {metadata.colors.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium tracking-widest text-neutral-500 uppercase">
              Max Price (PKR)
            </label>
            <input
              type="number"
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(e.target.value);
                setPage(1);
              }}
              placeholder="e.g. 5000"
              className="mt-2 w-full border border-neutral-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex w-full items-center justify-center gap-1.5 border border-neutral-900 px-4 py-2 text-xs tracking-widest uppercase hover:bg-neutral-100"
            >
              <X className="h-3.5 w-3.5" /> Reset
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="animate-pulse">
              <div className="aspect-[5/6] bg-stone-200" />
              <div className="mt-3 h-4 w-3/4 bg-stone-200" />
              <div className="mt-2 h-3 w-1/3 bg-stone-200" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="border border-neutral-200 bg-white py-20 text-center">
          <p className="font-editorial text-2xl">No pieces match your current selection.</p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-4 bg-neutral-900 px-6 py-2.5 text-xs tracking-widest text-white uppercase"
          >
            Clear All Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-5 gap-y-10 lg:grid-cols-4">
          {items.map((product) => (
            <ProductCard key={product.id} product={product} currency={currency} />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-14 flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="border border-neutral-300 px-4 py-2 text-xs uppercase disabled:opacity-40"
          >
            Previous
          </button>
          <span className="px-4 text-xs text-neutral-600">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="border border-neutral-300 px-4 py-2 text-xs uppercase disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
