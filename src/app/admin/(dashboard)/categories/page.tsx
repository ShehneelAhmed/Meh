"use client";

import React, { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<any[]>([]);
  const [collections, setCollections] = useState<any[]>([]);
  const [form, setForm] = useState({
    kind: "category" as "category" | "collection",
    name: "",
    description: "",
    audience: "all",
    imageUrl: "/images/catalog/tee-black.svg",
  });

  async function load() {
    const res = await fetch("/api/admin/categories", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setCategories(d.categories ?? []);
      setCollections(d.collections ?? []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setForm({ ...form, name: "", description: "" });
      load();
    }
  }

  async function remove(id: number, kind: "category" | "collection") {
    await fetch(`/api/admin/categories?id=${id}&kind=${kind}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-3xl font-semibold">Categories & Collections</h1>
        <p className="text-xs text-neutral-500">
          Organize storefront taxonomy, audience visibility, and curated edits
        </p>
      </div>

      <form
        onSubmit={save}
        className="grid grid-cols-1 gap-3 rounded border border-neutral-200 bg-white p-5 sm:grid-cols-5"
      >
        <select
          value={form.kind}
          onChange={(e) => setForm({ ...form, kind: e.target.value as any })}
          className="border px-3 py-2 text-xs"
        >
          <option value="category">Category</option>
          <option value="collection">Collection</option>
        </select>
        <input
          required
          placeholder="Name (e.g. Summer Collection)"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="border px-3 py-2 text-xs"
        />
        <input
          placeholder="Description"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          className="border px-3 py-2 text-xs"
        />
        <select
          value={form.audience}
          onChange={(e) => setForm({ ...form, audience: e.target.value })}
          className="border px-3 py-2 text-xs"
        >
          <option value="all">All</option>
          <option value="men">Men</option>
          <option value="women">Women</option>
          <option value="kids">Kids</option>
          <option value="unisex">Unisex</option>
        </select>
        <button
          type="submit"
          className="bg-neutral-950 px-4 py-2 text-xs font-medium text-white uppercase"
        >
          Add {form.kind}
        </button>
      </form>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded border border-neutral-200 bg-white p-5">
          <h2 className="text-sm font-semibold">Categories ({categories.length})</h2>
          <div className="mt-3 divide-y text-xs">
            {categories.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-2.5">
                <div>
                  <p className="font-medium">{c.name}</p>
                  <p className="text-neutral-500">
                    /{c.slug} · {c.audience} · {c.product_count} products
                  </p>
                </div>
                <button onClick={() => remove(c.id, "category")} className="text-red-600">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded border border-neutral-200 bg-white p-5">
          <h2 className="text-sm font-semibold">Collections ({collections.length})</h2>
          <div className="mt-3 divide-y text-xs">
            {collections.map((col) => (
              <div key={col.id} className="flex items-center justify-between py-2.5">
                <div>
                  <p className="font-medium">{col.name}</p>
                  <p className="text-neutral-500">
                    /{col.slug} · {col.product_count} products
                  </p>
                </div>
                <button onClick={() => remove(col.id, "collection")} className="text-red-600">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
