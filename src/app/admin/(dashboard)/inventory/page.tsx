"use client";

import React, { useEffect, useState } from "react";
import { formatCurrency } from "@/lib/format";

export default function AdminInventoryPage() {
  const [data, setData] = useState<any>(null);
  const [filter, setFilter] = useState<"all" | "low" | "out">("all");
  const [search, setSearch] = useState("");
  const [adjustTarget, setAdjustTarget] = useState<any>(null);
  const [mode, setMode] = useState<"add" | "remove" | "set">("add");
  const [qty, setQty] = useState("10");
  const [threshold, setThreshold] = useState("10");
  const [reason, setReason] = useState("Restock shipment");

  async function load() {
    const sp = new URLSearchParams();
    if (search.trim()) sp.set("q", search.trim());
    if (filter === "low") sp.set("lowStock", "1");
    if (filter === "out") sp.set("outOfStock", "1");
    const res = await fetch(`/api/admin/inventory?${sp.toString()}`, { cache: "no-store" });
    if (res.ok) setData(await res.json());
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, search]);

  async function applyAdjustment(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustTarget) return;
    const res = await fetch("/api/admin/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        variantId: adjustTarget.variant_id,
        mode,
        quantity: Number(qty),
        lowStockThreshold: Number(threshold),
        reason,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      alert(d.error || "Failed to update stock");
      return;
    }
    setAdjustTarget(null);
    load();
  }

  const val = data?.valuation || {};

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-3xl font-semibold">Inventory & Stock Control</h1>
        <p className="text-xs text-neutral-500">
          Variant-level stock management, atomic reservations, valuation, and audit history
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded border border-neutral-200 bg-white p-4">
          <p className="text-[11px] text-neutral-500 uppercase">Total Available Units</p>
          <p className="mt-1 text-2xl font-semibold">{val.total_units || 0}</p>
        </div>
        <div className="rounded border border-neutral-200 bg-white p-4">
          <p className="text-[11px] text-neutral-500 uppercase">Cost Valuation</p>
          <p className="mt-1 text-2xl font-semibold">
            {formatCurrency(Number(val.total_cost_value || 0))}
          </p>
        </div>
        <div className="rounded border border-neutral-200 bg-white p-4">
          <p className="text-[11px] text-neutral-500 uppercase">Retail Valuation</p>
          <p className="mt-1 text-2xl font-semibold">
            {formatCurrency(Number(val.total_retail_value || 0))}
          </p>
        </div>
        <div className="rounded border border-neutral-200 bg-white p-4">
          <p className="text-[11px] text-neutral-500 uppercase">Alerts</p>
          <p className="mt-1 text-2xl font-semibold">
            {val.low_stock_variants || 0} Low · {val.out_of_stock_variants || 0} Out
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-neutral-200 bg-white p-4">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search variant SKU or product..."
          className="w-72 rounded border border-neutral-300 px-3 py-2 text-xs"
        />
        <div className="flex gap-2 text-xs">
          {(["all", "low", "out"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded px-3 py-1.5 uppercase ${
                filter === f ? "bg-neutral-900 text-white" : "border border-neutral-300"
              }`}
            >
              {f === "all" ? "All Variants" : f === "low" ? "Low Stock" : "Out of Stock"}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded border border-neutral-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-neutral-200 bg-stone-50 text-neutral-500 uppercase">
            <tr>
              <th className="p-3">Product</th>
              <th className="p-3">Variant SKU</th>
              <th className="p-3">Color / Size</th>
              <th className="p-3">Available</th>
              <th className="p-3">Reserved</th>
              <th className="p-3">Threshold</th>
              <th className="p-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {(data?.items ?? []).map((item: any) => (
              <tr key={item.variant_id}>
                <td className="p-3 font-medium">{item.product_name}</td>
                <td className="p-3 font-mono">{item.variant_sku}</td>
                <td className="p-3">
                  {item.color_name} · {item.size_code}
                </td>
                <td className="p-3">
                  <span
                    className={`rounded px-2 py-0.5 font-semibold ${
                      item.quantity_available === 0
                        ? "bg-red-100 text-red-800"
                        : item.quantity_available <= item.low_stock_threshold
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {item.quantity_available}
                  </span>
                </td>
                <td className="p-3 text-neutral-500">{item.quantity_reserved}</td>
                <td className="p-3 text-neutral-500">{item.low_stock_threshold}</td>
                <td className="p-3 text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustTarget(item);
                      setThreshold(String(item.low_stock_threshold ?? 10));
                    }}
                    className="rounded border border-neutral-900 px-3 py-1 text-[11px] uppercase hover:bg-neutral-900 hover:text-white"
                  >
                    Adjust Stock
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Stock Movement Logs */}
      <div className="rounded border border-neutral-200 bg-white p-5">
        <h2 className="text-sm font-semibold">Inventory Adjustment Logs</h2>
        <div className="mt-3 max-h-64 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b text-neutral-500 uppercase">
              <tr>
                <th className="py-2">Variant</th>
                <th className="py-2">Type</th>
                <th className="py-2">Delta</th>
                <th className="py-2">Before → After</th>
                <th className="py-2">Reason</th>
                <th className="py-2">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {(data?.logs ?? []).map((l: any) => (
                <tr key={l.id}>
                  <td className="py-2">
                    {l.product_name} ({l.color_name}/{l.size_code})
                  </td>
                  <td className="py-2 uppercase">{l.change_type}</td>
                  <td className="py-2 font-mono">
                    {l.quantity_delta >= 0 ? `+${l.quantity_delta}` : l.quantity_delta}
                  </td>
                  <td className="py-2">
                    {l.quantity_before} → {l.quantity_after}
                  </td>
                  <td className="py-2 text-neutral-500">{l.reason}</td>
                  <td className="py-2 text-neutral-400">
                    {new Date(l.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={applyAdjustment} className="w-full max-w-md rounded bg-white p-6">
            <h3 className="font-editorial text-2xl font-semibold">
              Adjust Stock: {adjustTarget.product_name}
            </h3>
            <p className="text-xs text-neutral-500">
              {adjustTarget.color_name} · Size {adjustTarget.size_code} (Current:{" "}
              {adjustTarget.quantity_available})
            </p>
            <div className="mt-4 space-y-3">
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as any)}
                className="w-full border px-3 py-2 text-sm"
              >
                <option value="add">Add Stock (+)</option>
                <option value="remove">Remove Stock (-)</option>
                <option value="set">Set Exact Stock (=)</option>
              </select>
              <input
                type="number"
                min={0}
                required
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                placeholder="Quantity"
                className="w-full border px-3 py-2 text-sm"
              />
              <div>
                <label className="block text-[11px] text-neutral-500 uppercase">
                  Low Stock Threshold
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value)}
                  className="mt-1 w-full border px-3 py-2 text-sm"
                />
              </div>
              <input
                placeholder="Reason for log"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full border px-3 py-2 text-sm"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="border px-4 py-2 text-xs uppercase"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-neutral-950 px-5 py-2 text-xs text-white uppercase"
              >
                Apply
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
