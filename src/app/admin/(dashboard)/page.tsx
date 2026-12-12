"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bot,
  Boxes,
  DollarSign,
  Package,
  ShoppingCart,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency } from "@/lib/format";

export default function AdminOverviewPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/analytics?days=30", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="py-12 text-sm text-neutral-500">Loading analytics...</div>;
  }

  const k = data?.kpis || {};
  const cards = [
    {
      label: "Gross Revenue",
      value: formatCurrency(k.grossRevenue || 0),
      sub: `Net Revenue: ${formatCurrency(k.netRevenue || 0)}`,
      icon: DollarSign,
    },
    {
      label: "Gross Profit",
      value: formatCurrency(k.grossProfit || 0),
      sub: `Net Profit: ${formatCurrency(k.netProfit || 0)}`,
      icon: TrendingUp,
    },
    {
      label: "Total Orders",
      value: String(k.totalOrders || 0),
      sub: `${k.pendingOrders || 0} pending orders`,
      icon: ShoppingCart,
    },
    {
      label: "Customers",
      value: String(k.totalCustomers || 0),
      sub: `Month: ${k.monthOrders || 0} orders`,
      icon: Users,
    },
    {
      label: "Products & Stock",
      value: `${k.totalProducts || 0} / ${k.totalInventoryUnits || 0}u`,
      sub: `Retail Value: ${formatCurrency(k.inventoryRetailValue || 0)}`,
      icon: Package,
    },
    {
      label: "Stock Alerts",
      value: `${k.lowStockVariants || 0} Low / ${k.outOfStockVariants || 0} Out`,
      sub: "Variant stock thresholds",
      icon: AlertTriangle,
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-semibold">Executive Overview</h1>
          <p className="text-xs text-neutral-500">
            Real-time storefront operations, inventory valuation, and profitability
          </p>
        </div>
        <Link
          href="/admin/ai"
          className="inline-flex items-center gap-2 rounded bg-neutral-950 px-4 py-2.5 text-xs font-medium text-white hover:bg-neutral-800"
        >
          <Bot className="h-4 w-4" /> Open Gemini AI Command Center
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="rounded border border-neutral-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium tracking-wider text-neutral-500 uppercase">
                  {c.label}
                </p>
                <Icon className="h-4 w-4 text-neutral-400" />
              </div>
              <p className="mt-2 text-2xl font-semibold">{c.value}</p>
              <p className="mt-1 text-xs text-neutral-500">{c.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Revenue vs Gross Profit Chart */}
      <div className="rounded border border-neutral-200 bg-white p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">30-Day Revenue & Gross Profit (PKR)</h2>
            <p className="text-xs text-neutral-500">
              Revenue excludes cancelled orders; Gross Profit subtracts COGS
            </p>
          </div>
          <Boxes className="h-4 w-4 text-neutral-400" />
        </div>
        <div className="h-72 w-full">
          {data?.dailySeries && data.dailySeries.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue (PKR)"
                  stroke="#111111"
                  fill="#d6cfc4"
                />
                <Area
                  type="monotone"
                  dataKey="gross_profit"
                  name="Gross Profit (PKR)"
                  stroke="#059669"
                  fill="#a7f3d0"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-neutral-400">
              Place your first order to populate daily revenue & profit series.
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Best Selling Products */}
        <div className="rounded border border-neutral-200 bg-white p-6">
          <h2 className="text-base font-semibold">Best-Selling Products</h2>
          <div className="mt-4 divide-y divide-neutral-100">
            {(data?.bestSelling ?? []).slice(0, 6).map((p: any) => (
              <div key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                <div className="flex items-center gap-3">
                  <img
                    src={p.image_url || "/images/catalog/tee-black.svg"}
                    alt={p.name}
                    className="h-10 w-8 bg-stone-100 object-cover"
                  />
                  <div>
                    <p className="font-medium">{p.name}</p>
                    <p className="text-xs text-neutral-500">{p.sku}</p>
                  </div>
                </div>
                <div className="text-right text-xs">
                  <p className="font-semibold">{p.order_units_sold || p.sales_count} sold</p>
                  <p className="text-neutral-500">
                    {formatCurrency(Number(p.sale_price ?? p.original_price))}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Admin Activity */}
        <div className="rounded border border-neutral-200 bg-white p-6">
          <h2 className="text-base font-semibold">Recent Audit Activity</h2>
          <div className="mt-4 divide-y divide-neutral-100">
            {(data?.recentActivity ?? []).length === 0 ? (
              <p className="py-6 text-xs text-neutral-500">No admin actions logged yet.</p>
            ) : (
              data.recentActivity.slice(0, 8).map((a: any) => (
                <div key={a.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <p className="font-medium">{a.action}</p>
                    <p className="text-neutral-500">
                      {a.admin_name || "System"} · {a.entity_type} #{a.entity_id}
                    </p>
                  </div>
                  <span className="text-neutral-400">
                    {new Date(a.created_at).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
