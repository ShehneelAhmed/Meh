"use client";

import React, { useEffect, useState } from "react";
import { formatCurrency } from "@/lib/format";

export default function AdminMarketingPage() {
  const [discounts, setDiscounts] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [form, setForm] = useState({
    name: "",
    description: "",
    discountType: "percentage",
    scope: "storewide",
    value: "20",
    buyQuantity: "2",
    getQuantity: "1",
    couponCode: "",
    minPurchaseAmount: "0",
    maxDiscountAmount: "",
    priority: "10",
    isStackable: false,
    usageLimit: "",
    perCustomerLimit: "1",
    categoryId: "",
    startsAt: "",
    endsAt: "",
  });
  const [campForm, setCampForm] = useState({
    name: "",
    description: "",
    campaignType: "seasonal",
    startsAt: "",
    endsAt: "",
  });

  async function load() {
    const [mRes, cRes] = await Promise.all([
      fetch("/api/admin/marketing", { cache: "no-store" }),
      fetch("/api/admin/categories", { cache: "no-store" }),
    ]);
    if (mRes.ok) {
      const d = await mRes.json();
      setDiscounts(d.discounts ?? []);
      setCampaigns(d.campaigns ?? []);
    }
    if (cRes.ok) {
      const cd = await cRes.json();
      setCategories(cd.categories ?? []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function createOffer(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/marketing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "discount",
        name: form.name,
        description: form.description || undefined,
        discountType: form.discountType,
        scope: form.scope,
        value: Number(form.value || 0),
        buyQuantity: form.discountType === "buy_x_get_y" ? Number(form.buyQuantity || 2) : null,
        getQuantity: form.discountType === "buy_x_get_y" ? Number(form.getQuantity || 1) : null,
        couponCode: form.couponCode.trim() || null,
        minPurchaseAmount: Number(form.minPurchaseAmount || 0),
        maxDiscountAmount: form.maxDiscountAmount ? Number(form.maxDiscountAmount) : null,
        priority: Number(form.priority || 10),
        isStackable: form.isStackable,
        usageLimit: form.usageLimit ? Number(form.usageLimit) : null,
        perCustomerLimit: form.perCustomerLimit ? Number(form.perCustomerLimit) : null,
        categoryIds: form.scope === "category" && form.categoryId ? [Number(form.categoryId)] : [],
        startsAt: form.startsAt || null,
        endsAt: form.endsAt || null,
      }),
    });
    if (res.ok) {
      setForm({
        name: "",
        description: "",
        discountType: "percentage",
        scope: "storewide",
        value: "20",
        buyQuantity: "2",
        getQuantity: "1",
        couponCode: "",
        minPurchaseAmount: "0",
        maxDiscountAmount: "",
        priority: "10",
        isStackable: false,
        usageLimit: "",
        perCustomerLimit: "1",
        categoryId: "",
        startsAt: "",
        endsAt: "",
      });
      load();
    } else {
      const d = await res.json();
      alert(d.error || "Could not create discount");
    }
  }

  async function createCampaign(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/marketing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "campaign",
        name: campForm.name,
        description: campForm.description,
        campaignType: campForm.campaignType,
        startsAt: campForm.startsAt || null,
        endsAt: campForm.endsAt || null,
      }),
    });
    if (res.ok) {
      setCampForm({ name: "", description: "", campaignType: "seasonal", startsAt: "", endsAt: "" });
      load();
    }
  }

  async function toggle(id: number, current: number) {
    await fetch("/api/admin/marketing", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isActive: !current }),
    });
    load();
  }

  async function remove(id: number) {
    await fetch(`/api/admin/marketing?id=${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-3xl font-semibold">
          Discounts, Coupons & Promotional Campaigns
        </h1>
        <p className="text-xs text-neutral-500">
          Server-side promotion engine: percentage, fixed, BOGO, Buy X Get Y, free shipping, priority stacking, and scheduled flash sales
        </p>
      </div>

      <form
        onSubmit={createOffer}
        className="grid grid-cols-1 gap-3 rounded border border-neutral-200 bg-white p-5 text-xs sm:grid-cols-4"
      >
        <input
          required
          placeholder="Offer Name (e.g. Summer Flash Sale)"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="border px-3 py-2 sm:col-span-2"
        />
        <select
          value={form.discountType}
          onChange={(e) => setForm({ ...form, discountType: e.target.value })}
          className="border px-3 py-2"
        >
          <option value="percentage">Percentage (%)</option>
          <option value="fixed">Fixed Amount (PKR)</option>
          <option value="bogo">Buy 1 Get 1 Free</option>
          <option value="buy_x_get_y">Buy X Get Y</option>
          <option value="free_shipping">Free Shipping</option>
        </select>
        <select
          value={form.scope}
          onChange={(e) => setForm({ ...form, scope: e.target.value })}
          className="border px-3 py-2"
        >
          <option value="storewide">Storewide</option>
          <option value="min_cart">Minimum Cart Value</option>
          <option value="first_order">First Order Only</option>
          <option value="category">Category Specific</option>
          <option value="product">Product Specific</option>
        </select>

        {form.discountType === "buy_x_get_y" && (
          <>
            <input
              type="number"
              min={1}
              placeholder="Buy X Quantity"
              value={form.buyQuantity}
              onChange={(e) => setForm({ ...form, buyQuantity: e.target.value })}
              className="border px-3 py-2"
            />
            <input
              type="number"
              min={1}
              placeholder="Get Y Free"
              value={form.getQuantity}
              onChange={(e) => setForm({ ...form, getQuantity: e.target.value })}
              className="border px-3 py-2"
            />
          </>
        )}

        {form.scope === "category" && (
          <select
            value={form.categoryId}
            onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
            className="border px-3 py-2 sm:col-span-2"
          >
            <option value="">Select Target Category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}

        <input
          type="number"
          required
          placeholder="Value (% or PKR)"
          value={form.value}
          onChange={(e) => setForm({ ...form, value: e.target.value })}
          className="border px-3 py-2"
        />
        <input
          placeholder="Coupon Code (Optional e.g. SUMMER25)"
          value={form.couponCode}
          onChange={(e) => setForm({ ...form, couponCode: e.target.value.toUpperCase() })}
          className="border px-3 py-2 uppercase"
        />
        <input
          type="number"
          placeholder="Min Cart Purchase (PKR)"
          value={form.minPurchaseAmount}
          onChange={(e) => setForm({ ...form, minPurchaseAmount: e.target.value })}
          className="border px-3 py-2"
        />
        <input
          type="number"
          placeholder="Max Discount Cap (PKR)"
          value={form.maxDiscountAmount}
          onChange={(e) => setForm({ ...form, maxDiscountAmount: e.target.value })}
          className="border px-3 py-2"
        />
        <input
          type="number"
          placeholder="Global Usage Limit"
          value={form.usageLimit}
          onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
          className="border px-3 py-2"
        />
        <input
          type="number"
          placeholder="Per-Customer Limit"
          value={form.perCustomerLimit}
          onChange={(e) => setForm({ ...form, perCustomerLimit: e.target.value })}
          className="border px-3 py-2"
        />
        <div>
          <label className="block text-[10px] text-neutral-500 uppercase">Starts At</label>
          <input
            type="datetime-local"
            value={form.startsAt}
            onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
            className="w-full border px-2 py-1.5"
          />
        </div>
        <div>
          <label className="block text-[10px] text-neutral-500 uppercase">Ends At</label>
          <input
            type="datetime-local"
            value={form.endsAt}
            onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
            className="w-full border px-2 py-1.5"
          />
        </div>

        <label className="flex items-center gap-2 sm:col-span-2">
          <input
            type="checkbox"
            checked={form.isStackable}
            onChange={(e) => setForm({ ...form, isStackable: e.target.checked })}
          />
          Allow stacking with other promotions (priority {form.priority})
        </label>

        <button
          type="submit"
          className="bg-neutral-950 px-4 py-2 text-xs font-medium text-white uppercase sm:col-span-2"
        >
          Create Promotion
        </button>
      </form>

      <div className="overflow-x-auto rounded border border-neutral-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b bg-stone-50 text-neutral-500 uppercase">
            <tr>
              <th className="p-3">Promotion</th>
              <th className="p-3">Type & Scope</th>
              <th className="p-3">Coupon</th>
              <th className="p-3">Usage</th>
              <th className="p-3">Discount Given</th>
              <th className="p-3">Attributed Revenue</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {discounts.map((d) => (
              <tr key={d.id}>
                <td className="p-3 font-medium">{d.name}</td>
                <td className="p-3 uppercase">
                  {d.discount_type} ({d.value}) · {d.scope}
                </td>
                <td className="p-3 font-mono">{d.coupon_code || "Auto"}</td>
                <td className="p-3">{d.usage_count}</td>
                <td className="p-3">{formatCurrency(Number(d.total_discount_given || 0))}</td>
                <td className="p-3">{formatCurrency(Number(d.attributed_revenue || 0))}</td>
                <td className="p-3">
                  <button
                    type="button"
                    onClick={() => toggle(d.id, d.is_active)}
                    className={`rounded px-2 py-0.5 uppercase ${
                      d.is_active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-neutral-200 text-neutral-600"
                    }`}
                  >
                    {d.is_active ? "Active" : "Paused"}
                  </button>
                </td>
                <td className="p-3 text-right">
                  <button
                    type="button"
                    onClick={() => remove(d.id)}
                    className="text-red-600 underline"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Campaigns Section */}
      <div className="rounded border border-neutral-200 bg-white p-5">
        <h2 className="text-sm font-semibold uppercase">Promotional Campaigns</h2>
        <form onSubmit={createCampaign} className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-4">
          <input
            required
            placeholder="Campaign Name"
            value={campForm.name}
            onChange={(e) => setCampForm({ ...campForm, name: e.target.value })}
            className="border px-3 py-2"
          />
          <select
            value={campForm.campaignType}
            onChange={(e) => setCampForm({ ...campForm, campaignType: e.target.value })}
            className="border px-3 py-2"
          >
            <option value="seasonal">Seasonal</option>
            <option value="flash_sale">Flash Sale</option>
            <option value="collection">Collection Launch</option>
            <option value="clearance">Clearance</option>
            <option value="loyalty">Loyalty</option>
          </select>
          <input
            placeholder="Description"
            value={campForm.description}
            onChange={(e) => setCampForm({ ...campForm, description: e.target.value })}
            className="border px-3 py-2"
          />
          <button type="submit" className="bg-neutral-900 px-4 py-2 text-white uppercase">
            Add Campaign
          </button>
        </form>
        <div className="mt-4 divide-y text-xs">
          {campaigns.map((c) => (
            <div key={c.id} className="flex justify-between py-2">
              <span className="font-medium">
                {c.name} <span className="text-neutral-400 uppercase">({c.campaign_type})</span>
              </span>
              <span className="uppercase">{c.is_active ? "Active" : "Inactive"}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
