"use client";

import React, { useEffect, useState } from "react";
import { Download, Plus, Trash2, Upload } from "lucide-react";
import { formatCurrency } from "@/lib/format";

interface VariantRow {
  sizeCode: string;
  colorName: string;
  colorHex: string;
  initialStock: number;
  priceOverride?: number | null;
}

interface ImageRow {
  imageUrl: string;
  altText?: string;
  isPrimary: boolean;
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    id: undefined as number | undefined,
    sku: "",
    name: "",
    categoryId: "",
    originalPrice: "",
    salePrice: "",
    costPrice: "",
    genderSegment: "unisex",
    fitType: "Regular Fit",
    shortDescription: "",
    description: "",
    fabricCare: "",
    seoTitle: "",
    seoDescription: "",
    status: "active",
    isFeatured: false,
    isNewArrival: true,
    isBestSeller: false,
    isTrending: false,
    images: [{ imageUrl: "/images/catalog/tee-black.svg", isPrimary: true }] as ImageRow[],
    variants: [
      { sizeCode: "S", colorName: "Black", colorHex: "#111111", initialStock: 10 },
      { sizeCode: "M", colorName: "Black", colorHex: "#111111", initialStock: 20 },
    ] as VariantRow[],
  });

  async function load() {
    const sp = new URLSearchParams();
    if (search.trim()) sp.set("q", search.trim());
    if (statusFilter !== "all") sp.set("status", statusFilter);
    const res = await fetch(`/api/admin/products?${sp.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setProducts(d.items ?? []);
      setCategories(d.categories ?? []);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, statusFilter]);

  async function openEditModal(productId: number) {
    const res = await fetch(`/api/admin/products/${productId}`, { cache: "no-store" });
    if (!res.ok) return;
    const { product: p } = await res.json();
    if (!p) return;

    setForm({
      id: p.id,
      sku: p.sku,
      name: p.name,
      categoryId: p.category_id ? String(p.category_id) : "",
      originalPrice: String(p.original_price),
      salePrice: p.sale_price ? String(p.sale_price) : "",
      costPrice: String(p.cost_price || 0),
      genderSegment: p.gender_segment || "unisex",
      fitType: p.fit_type || "",
      shortDescription: p.short_description || "",
      description: p.description || "",
      fabricCare: p.fabric_care || "",
      seoTitle: p.seo_title || "",
      seoDescription: p.seo_description || "",
      status: p.status,
      isFeatured: Boolean(p.is_featured),
      isNewArrival: Boolean(p.is_new_arrival),
      isBestSeller: Boolean(p.is_best_seller),
      isTrending: Boolean(p.is_trending),
      images:
        p.images?.length > 0
          ? p.images.map((img: any) => ({
              imageUrl: img.image_url,
              altText: img.alt_text || "",
              isPrimary: Boolean(img.is_primary),
            }))
          : [{ imageUrl: "/images/catalog/tee-black.svg", isPrimary: true }],
      variants:
        p.variants?.length > 0
          ? p.variants.map((v: any) => ({
              sizeCode: v.size_code,
              colorName: v.color_name,
              colorHex: v.hex_code || "#111111",
              initialStock: Number(v.quantity_available || 0),
              priceOverride: v.price_override ? Number(v.price_override) : null,
            }))
          : [{ sizeCode: "M", colorName: "Black", colorHex: "#111111", initialStock: 0 }],
    });
    setModalOpen(true);
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const uploaded: ImageRow[] = [];
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("folder", "catalog");
        const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
        const d = await res.json();
        if (res.ok && d.url) {
          uploaded.push({ imageUrl: d.url, isPrimary: false });
        }
      }
      if (uploaded.length > 0) {
        setForm((prev) => ({
          ...prev,
          images: [...prev.images, ...uploaded].map((img, i) => ({
            ...img,
            isPrimary: i === 0 || img.isPrimary,
          })),
        }));
      }
    } finally {
      setUploading(false);
    }
  }

  async function handleCsvImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return;
    const rows = lines.slice(1).map((line) => {
      const cols = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
      return {
        sku: cols[0],
        name: cols[1],
        originalPrice: Number(cols[2] || 2000),
        salePrice: cols[3] ? Number(cols[3]) : null,
        costPrice: Number(cols[4] || 0),
        status: (cols[5] as "active" | "draft" | "archived") || "active",
      };
    });
    const res = await fetch("/api/admin/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "import_csv", csvRows: rows }),
    });
    if (res.ok) {
      load();
    }
  }

  async function saveProduct(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      id: form.id,
      sku: form.sku,
      name: form.name,
      categoryId: form.categoryId ? Number(form.categoryId) : null,
      originalPrice: Number(form.originalPrice),
      salePrice: form.salePrice ? Number(form.salePrice) : null,
      costPrice: Number(form.costPrice || 0),
      genderSegment: form.genderSegment,
      fitType: form.fitType,
      shortDescription: form.shortDescription,
      description: form.description,
      fabricCare: form.fabricCare,
      seoTitle: form.seoTitle || undefined,
      seoDescription: form.seoDescription || undefined,
      status: form.status,
      isFeatured: form.isFeatured,
      isNewArrival: form.isNewArrival,
      isBestSeller: form.isBestSeller,
      isTrending: form.isTrending,
      images: form.images.filter((i) => i.imageUrl.trim()),
      variants: form.variants.filter((v) => v.sizeCode.trim() && v.colorName.trim()),
    };

    const res = await fetch("/api/admin/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setModalOpen(false);
      await load();
    } else {
      const err = await res.json();
      alert(err.error || "Failed to save product");
    }
  }

  async function deleteProduct(id: number) {
    if (!confirm("Archive/soft-delete this product?")) return;
    const res = await fetch(`/api/admin/products/${id}`, { method: "DELETE" });
    if (res.ok) load();
  }

  async function bulkAction(action: "activate" | "draft" | "archive" | "delete") {
    if (selectedIds.length === 0) return;
    await fetch("/api/admin/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, productIds: selectedIds }),
    });
    setSelectedIds([]);
    load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-semibold">Product Catalog</h1>
          <p className="text-xs text-neutral-500">
            Create, edit, import/export, and manage multi-images, variants & cost margins
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-neutral-300 bg-white px-4 py-2 text-xs font-medium">
            <Upload className="h-3.5 w-3.5" /> Import CSV
            <input type="file" accept=".csv" onChange={handleCsvImport} className="hidden" />
          </label>
          <a
            href="/api/admin/products?format=csv"
            download="meh-products-export.csv"
            className="inline-flex items-center gap-1.5 rounded border border-neutral-300 bg-white px-4 py-2 text-xs font-medium"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </a>
          <button
            type="button"
            onClick={() => {
              setForm({
                id: undefined,
                sku: `MEH-${Date.now().toString().slice(-4)}`,
                name: "",
                categoryId: categories[0]?.id ? String(categories[0].id) : "",
                originalPrice: "3500",
                salePrice: "",
                costPrice: "1400",
                genderSegment: "unisex",
                fitType: "Regular Fit",
                shortDescription: "",
                description: "",
                fabricCare: "100% Combed Cotton",
                seoTitle: "",
                seoDescription: "",
                status: "active",
                isFeatured: false,
                isNewArrival: true,
                isBestSeller: false,
                isTrending: false,
                images: [{ imageUrl: "/images/catalog/tee-black.svg", isPrimary: true }],
                variants: [
                  { sizeCode: "S", colorName: "Black", colorHex: "#111111", initialStock: 10 },
                  { sizeCode: "M", colorName: "Black", colorHex: "#111111", initialStock: 20 },
                  { sizeCode: "L", colorName: "Black", colorHex: "#111111", initialStock: 15 },
                ],
              });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded bg-neutral-950 px-4 py-2 text-xs font-medium text-white"
          >
            <Plus className="h-4 w-4" /> New Product
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-neutral-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products by name or SKU..."
            className="w-72 rounded border border-neutral-300 px-3 py-2 text-xs"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded border border-neutral-300 px-3 py-2 text-xs uppercase"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <span>{selectedIds.length} selected:</span>
            <button onClick={() => bulkAction("activate")} className="rounded border px-2.5 py-1">
              Activate
            </button>
            <button onClick={() => bulkAction("draft")} className="rounded border px-2.5 py-1">
              Set Draft
            </button>
            <button onClick={() => bulkAction("archive")} className="rounded border px-2.5 py-1">
              Archive
            </button>
            <button
              onClick={() => bulkAction("delete")}
              className="rounded bg-red-600 px-2.5 py-1 text-white"
            >
              Delete
            </button>
          </div>
        )}
      </div>

      <div className="overflow-x-auto rounded border border-neutral-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-neutral-200 bg-stone-50 text-neutral-500 uppercase">
            <tr>
              <th className="p-3">
                <input
                  type="checkbox"
                  checked={products.length > 0 && selectedIds.length === products.length}
                  onChange={(e) =>
                    setSelectedIds(e.target.checked ? products.map((p) => p.id) : [])
                  }
                />
              </th>
              <th className="p-3">Product</th>
              <th className="p-3">SKU</th>
              <th className="p-3">Price</th>
              <th className="p-3">Cost</th>
              <th className="p-3">Stock</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {products.map((p) => (
              <tr key={p.id} className="hover:bg-stone-50">
                <td className="p-3">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(p.id)}
                    onChange={(e) =>
                      setSelectedIds((prev) =>
                        e.target.checked ? [...prev, p.id] : prev.filter((x) => x !== p.id)
                      )
                    }
                  />
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={p.primary_image || "/images/catalog/tee-black.svg"}
                      alt={p.name}
                      className="h-10 w-8 bg-stone-100 object-cover"
                    />
                    <div>
                      <p className="font-medium text-neutral-900">{p.name}</p>
                      <p className="text-[11px] text-neutral-500">
                        {p.category_name || "Uncategorized"} · {p.variants?.length || 0} variants
                      </p>
                    </div>
                  </div>
                </td>
                <td className="p-3 font-mono">{p.sku}</td>
                <td className="p-3">
                  {formatCurrency(Number(p.sale_price ?? p.original_price))}
                  {p.sale_price && (
                    <span className="ml-1 text-neutral-400 line-through">
                      {formatCurrency(Number(p.original_price))}
                    </span>
                  )}
                </td>
                <td className="p-3 text-neutral-500">{formatCurrency(Number(p.cost_price || 0))}</td>
                <td className="p-3 font-medium">{p.total_stock}</td>
                <td className="p-3 uppercase">{p.status}</td>
                <td className="p-3 text-right">
                  <button
                    type="button"
                    onClick={() => openEditModal(p.id)}
                    className="mr-3 underline"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteProduct(p.id)}
                    className="text-red-600 hover:text-red-800"
                  >
                    <Trash2 className="inline h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded bg-white p-6">
            <h2 className="font-editorial text-2xl font-semibold">
              {form.id ? "Edit Product" : "Create Product"}
            </h2>
            <form onSubmit={saveProduct} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <input
                required
                placeholder="Product Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="border px-3 py-2 text-sm sm:col-span-2"
              />
              <input
                required
                placeholder="SKU"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                className="border px-3 py-2 text-sm"
              />
              <select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                className="border px-3 py-2 text-sm"
              >
                <option value="">No Category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                required
                type="number"
                placeholder="Original Price (PKR)"
                value={form.originalPrice}
                onChange={(e) => setForm({ ...form, originalPrice: e.target.value })}
                className="border px-3 py-2 text-sm"
              />
              <input
                type="number"
                placeholder="Sale Price (Optional)"
                value={form.salePrice}
                onChange={(e) => setForm({ ...form, salePrice: e.target.value })}
                className="border px-3 py-2 text-sm"
              />
              <input
                type="number"
                placeholder="Cost Price (Admin Only)"
                value={form.costPrice}
                onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                className="border px-3 py-2 text-sm"
              />
              <select
                value={form.genderSegment}
                onChange={(e) => setForm({ ...form, genderSegment: e.target.value })}
                className="border px-3 py-2 text-sm"
              >
                <option value="unisex">Unisex</option>
                <option value="men">Men</option>
                <option value="women">Women</option>
                <option value="kids">Kids</option>
              </select>
              <input
                placeholder="Fit Type (e.g. Oversized Fit)"
                value={form.fitType}
                onChange={(e) => setForm({ ...form, fitType: e.target.value })}
                className="border px-3 py-2 text-sm"
              />
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="border px-3 py-2 text-sm"
              >
                <option value="active">Active</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>

              <input
                placeholder="Short description"
                value={form.shortDescription}
                onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                className="border px-3 py-2 text-sm sm:col-span-2"
              />
              <textarea
                rows={3}
                placeholder="Full editorial product description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="border px-3 py-2 text-sm sm:col-span-2"
              />
              <input
                placeholder="Fabric & Care (e.g. 100% Combed Cotton)"
                value={form.fabricCare}
                onChange={(e) => setForm({ ...form, fabricCare: e.target.value })}
                className="border px-3 py-2 text-sm sm:col-span-2"
              />

              {/* Multi-image manager */}
              <div className="space-y-2 border p-3 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase">
                    Product Images ({form.images.length})
                  </span>
                  <div className="flex gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1 border bg-stone-50 px-2.5 py-1 text-xs">
                      <Upload className="h-3.5 w-3.5" />
                      {uploading ? "Uploading..." : "Upload Image(s)"}
                      <input
                        type="file"
                        multiple
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          images: [...p.images, { imageUrl: "", isPrimary: false }],
                        }))
                      }
                      className="border px-2.5 py-1 text-xs"
                    >
                      + Add URL
                    </button>
                  </div>
                </div>
                {form.images.map((img, idx) => (
                  <div key={idx} className="flex items-center gap-2 text-xs">
                    <input
                      value={img.imageUrl}
                      placeholder="/images/catalog/..."
                      onChange={(e) => {
                        const next = [...form.images];
                        next[idx] = { ...next[idx], imageUrl: e.target.value };
                        setForm({ ...form, images: next });
                      }}
                      className="flex-1 border px-2 py-1.5"
                    />
                    <label className="flex items-center gap-1">
                      <input
                        type="radio"
                        name="primaryImg"
                        checked={img.isPrimary}
                        onChange={() =>
                          setForm({
                            ...form,
                            images: form.images.map((im, i) => ({
                              ...im,
                              isPrimary: i === idx,
                            })),
                          })
                        }
                      />
                      Primary
                    </label>
                    {form.images.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            images: form.images.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-red-600"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Multi-variant manager */}
              <div className="space-y-2 border p-3 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase">
                    Variants (Size / Color / Stock)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        variants: [
                          ...p.variants,
                          { sizeCode: "L", colorName: "Black", colorHex: "#111111", initialStock: 10 },
                        ],
                      }))
                    }
                    className="border px-2.5 py-1 text-xs"
                  >
                    + Add Variant
                  </button>
                </div>
                {form.variants.map((v, idx) => (
                  <div key={idx} className="grid grid-cols-5 gap-2 text-xs">
                    <input
                      placeholder="Size (S/M/L)"
                      value={v.sizeCode}
                      onChange={(e) => {
                        const next = [...form.variants];
                        next[idx] = { ...next[idx], sizeCode: e.target.value };
                        setForm({ ...form, variants: next });
                      }}
                      className="border px-2 py-1"
                    />
                    <input
                      placeholder="Color (Black)"
                      value={v.colorName}
                      onChange={(e) => {
                        const next = [...form.variants];
                        next[idx] = { ...next[idx], colorName: e.target.value };
                        setForm({ ...form, variants: next });
                      }}
                      className="border px-2 py-1"
                    />
                    <input
                      type="color"
                      value={v.colorHex}
                      onChange={(e) => {
                        const next = [...form.variants];
                        next[idx] = { ...next[idx], colorHex: e.target.value };
                        setForm({ ...form, variants: next });
                      }}
                      className="h-7 w-full border"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Stock"
                      disabled={Boolean(form.id)}
                      title={
                        form.id
                          ? "Manage existing variant stock from Inventory page"
                          : "Initial stock"
                      }
                      value={v.initialStock}
                      onChange={(e) => {
                        const next = [...form.variants];
                        next[idx] = { ...next[idx], initialStock: Number(e.target.value) };
                        setForm({ ...form, variants: next });
                      }}
                      className="border px-2 py-1 disabled:bg-stone-100"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          variants: form.variants.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              <input
                placeholder="SEO Meta Title (optional)"
                value={form.seoTitle}
                onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                className="border px-3 py-2 text-xs"
              />
              <input
                placeholder="SEO Meta Description (optional)"
                value={form.seoDescription}
                onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
                className="border px-3 py-2 text-xs"
              />

              <div className="flex flex-wrap gap-4 text-xs sm:col-span-2">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                  />
                  Featured
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={form.isNewArrival}
                    onChange={(e) => setForm({ ...form, isNewArrival: e.target.checked })}
                  />
                  New Arrival
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={form.isBestSeller}
                    onChange={(e) => setForm({ ...form, isBestSeller: e.target.checked })}
                  />
                  Best Seller
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={form.isTrending}
                    onChange={(e) => setForm({ ...form, isTrending: e.target.checked })}
                  />
                  Trending
                </label>
              </div>
              <div className="flex justify-end gap-3 pt-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="border px-4 py-2 text-xs uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-neutral-950 px-5 py-2 text-xs font-medium text-white uppercase"
                >
                  Save Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
