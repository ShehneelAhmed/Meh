"use client";

import React, { useEffect, useState } from "react";
import { formatCurrency } from "@/lib/format";

export default function AdminShippingPage() {
  const [zones, setZones] = useState<any[]>([]);
  const [form, setForm] = useState({
    id: undefined as number | undefined,
    name: "",
    citiesText: "Lahore, Islamabad",
    baseCharge: "250",
    freeShippingThreshold: "5000",
    estimatedDays: "2-3 business days",
    codAvailable: true,
    isActive: true,
  });

  async function load() {
    const res = await fetch("/api/admin/shipping", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setZones(d.zones ?? []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function saveZone(e: React.FormEvent) {
    e.preventDefault();
    const cities = form.citiesText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    await fetch("/api/admin/shipping", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: form.id,
        name: form.name,
        cities,
        baseCharge: Number(form.baseCharge),
        freeShippingThreshold: form.freeShippingThreshold
          ? Number(form.freeShippingThreshold)
          : null,
        estimatedDays: form.estimatedDays,
        codAvailable: form.codAvailable,
        isActive: form.isActive,
      }),
    });
    setForm({
      id: undefined,
      name: "",
      citiesText: "Lahore, Islamabad",
      baseCharge: "250",
      freeShippingThreshold: "5000",
      estimatedDays: "2-3 business days",
      codAvailable: true,
      isActive: true,
    });
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-3xl font-semibold">Pakistan Shipping & Zones</h1>
        <p className="text-xs text-neutral-500">
          City-based delivery fees, free shipping thresholds, COD availability, and courier ETAs
        </p>
      </div>

      <form
        onSubmit={saveZone}
        className="grid grid-cols-1 gap-3 rounded border bg-white p-5 text-xs sm:grid-cols-3"
      >
        <input
          required
          placeholder="Zone Name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="border px-3 py-2"
        />
        <input
          required
          placeholder="Cities (comma-separated)"
          value={form.citiesText}
          onChange={(e) => setForm({ ...form, citiesText: e.target.value })}
          className="border px-3 py-2 sm:col-span-2"
        />
        <input
          required
          type="number"
          placeholder="Base Delivery Fee (PKR)"
          value={form.baseCharge}
          onChange={(e) => setForm({ ...form, baseCharge: e.target.value })}
          className="border px-3 py-2"
        />
        <input
          type="number"
          placeholder="Free Shipping Threshold (PKR)"
          value={form.freeShippingThreshold}
          onChange={(e) => setForm({ ...form, freeShippingThreshold: e.target.value })}
          className="border px-3 py-2"
        />
        <input
          required
          placeholder="Estimated Days (e.g. 2-3 business days)"
          value={form.estimatedDays}
          onChange={(e) => setForm({ ...form, estimatedDays: e.target.value })}
          className="border px-3 py-2"
        />
        <div className="flex items-center gap-4 sm:col-span-2">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.codAvailable}
              onChange={(e) => setForm({ ...form, codAvailable: e.target.checked })}
            />
            COD Available
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            />
            Zone Active
          </label>
        </div>
        <div className="flex gap-2">
          {form.id && (
            <button
              type="button"
              onClick={() =>
                setForm({
                  id: undefined,
                  name: "",
                  citiesText: "",
                  baseCharge: "250",
                  freeShippingThreshold: "5000",
                  estimatedDays: "2-3 business days",
                  codAvailable: true,
                  isActive: true,
                })
              }
              className="border px-4 py-2 uppercase"
            >
              Cancel Edit
            </button>
          )}
          <button type="submit" className="bg-neutral-950 px-5 py-2.5 text-white uppercase">
            {form.id ? "Update Zone" : "Add Shipping Zone"}
          </button>
        </div>
      </form>

      <div className="space-y-4">
        {zones.map((z) => (
          <div key={z.id} className="rounded border bg-white p-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">
                {z.name} {!z.is_active && <span className="text-red-600">(Inactive)</span>}
              </h2>
              <div className="flex items-center gap-3">
                <span className="font-medium">
                  Fee: {formatCurrency(Number(z.base_charge))} · Free above{" "}
                  {formatCurrency(Number(z.free_shipping_threshold || 0))} · {z.estimated_days}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      id: z.id,
                      name: z.name,
                      citiesText: (z.cities ?? []).join(", "),
                      baseCharge: String(z.base_charge),
                      freeShippingThreshold: z.free_shipping_threshold
                        ? String(z.free_shipping_threshold)
                        : "",
                      estimatedDays: z.estimated_days,
                      codAvailable: Boolean(z.cod_available),
                      isActive: Boolean(z.is_active),
                    })
                  }
                  className="border border-neutral-900 px-3 py-1 uppercase"
                >
                  Edit
                </button>
              </div>
            </div>
            <p className="mt-2 text-neutral-500">Cities: {(z.cities ?? []).join(", ")}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
