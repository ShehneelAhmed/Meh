"use client";

import React, { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { formatCurrency } from "@/lib/format";

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [returns, setReturns] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [activeOrder, setActiveOrder] = useState<any>(null);
  const [trackingInput, setTrackingInput] = useState("");
  const [courierInput, setCourierInput] = useState("");

  async function load() {
    const sp = new URLSearchParams();
    if (statusFilter !== "all") sp.set("status", statusFilter);
    if (search.trim()) sp.set("q", search.trim());
    const res = await fetch(`/api/admin/orders?${sp.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setOrders(d.orders ?? []);
      setReturns(d.returns ?? []);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, search]);

  async function inspectOrder(orderNumber: string) {
    const res = await fetch(`/api/admin/orders?orderNumber=${encodeURIComponent(orderNumber)}`);
    if (res.ok) {
      const d = await res.json();
      setActiveOrder(d.order);
      setTrackingInput(d.order?.tracking_number || "");
      setCourierInput(d.order?.courier_name || "TCS Pakistan");
    }
  }

  async function updateStatus(orderId: number, newStatus: string) {
    await fetch("/api/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, newStatus }),
    });
    await load();
    if (activeOrder) inspectOrder(activeOrder.order_number);
  }

  async function saveShipment(e: React.FormEvent) {
    e.preventDefault();
    if (!activeOrder) return;
    await fetch("/api/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: activeOrder.id,
        courierName: courierInput,
        trackingNumber: trackingInput,
        shipmentStatus: trackingInput ? "dispatched" : undefined,
      }),
    });
    inspectOrder(activeOrder.order_number);
    load();
  }

  async function resolveReturn(returnId: number, status: string) {
    await fetch("/api/admin/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ returnId, returnStatus: status }),
    });
    load();
  }

  return (
    <div className="space-y-6">
      <div className="no-print">
        <h1 className="font-editorial text-3xl font-semibold">Orders, Fulfillment & Returns</h1>
        <p className="text-xs text-neutral-500">
          Process orders, assign courier tracking, print invoices, and handle returns/refunds
        </p>
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded border border-neutral-200 bg-white p-4">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search order #, customer name, email, phone..."
          className="w-80 rounded border border-neutral-300 px-3 py-2 text-xs"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded border border-neutral-300 px-3 py-2 text-xs uppercase"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="processing">Processing</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <div className="no-print overflow-x-auto rounded border border-neutral-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b bg-stone-50 text-neutral-500 uppercase">
            <tr>
              <th className="p-3">Order #</th>
              <th className="p-3">Customer</th>
              <th className="p-3">City</th>
              <th className="p-3">Payment</th>
              <th className="p-3">Status</th>
              <th className="p-3">Total</th>
              <th className="p-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {orders.map((o) => (
              <tr key={o.id} className="hover:bg-stone-50">
                <td className="p-3 font-semibold">{o.order_number}</td>
                <td className="p-3">
                  <p className="font-medium">{o.customer_name}</p>
                  <p className="text-neutral-500">{o.customer_phone}</p>
                </td>
                <td className="p-3">{o.shipping_city}</td>
                <td className="p-3 uppercase">
                  {o.payment_method} · {o.payment_status}
                </td>
                <td className="p-3 uppercase font-medium">{o.order_status}</td>
                <td className="p-3 font-medium">
                  {formatCurrency(Number(o.grand_total), o.currency)}
                </td>
                <td className="p-3 text-right">
                  <button
                    type="button"
                    onClick={() => inspectOrder(o.order_number)}
                    className="rounded border border-neutral-900 px-3 py-1 text-[11px] uppercase"
                  >
                    Manage / Invoice
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {returns.length > 0 && (
        <div className="no-print rounded border border-neutral-200 bg-white p-5">
          <h2 className="text-sm font-semibold">Return & Exchange Requests</h2>
          <div className="mt-3 space-y-2">
            {returns.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 border p-3 text-xs"
              >
                <div>
                  <span className="font-semibold">{r.order_number}</span> · {r.customer_name} ·{" "}
                  <span className="uppercase">{r.request_type}</span> — {r.reason}
                </div>
                <div className="flex items-center gap-2">
                  <span className="uppercase font-medium">{r.status}</span>
                  <button
                    onClick={() => resolveReturn(r.id, "approved")}
                    className="rounded border px-2 py-1"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => resolveReturn(r.id, "completed")}
                    className="rounded bg-neutral-900 px-2 py-1 text-white"
                  >
                    Complete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Order Detail + Printable Invoice Modal */}
      {activeOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded bg-white p-8">
            <div className="flex items-start justify-between border-b pb-4">
              <div>
                <p className="text-xs uppercase text-neutral-500">Tax / Commercial Invoice</p>
                <h2 className="font-editorial text-3xl font-semibold">
                  {activeOrder.order_number}
                </h2>
                <p className="text-xs text-neutral-500">
                  {new Date(activeOrder.created_at).toLocaleString()}
                </p>
              </div>
              <div className="no-print flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs uppercase"
                >
                  <Printer className="h-3.5 w-3.5" /> Print Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setActiveOrder(null)}
                  className="bg-neutral-900 px-3 py-1.5 text-xs text-white uppercase"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-6 text-xs">
              <div>
                <p className="font-semibold uppercase text-neutral-500">Bill / Ship To</p>
                <p className="mt-1 font-medium">{activeOrder.customer_name}</p>
                <p>{activeOrder.customer_email}</p>
                <p>{activeOrder.customer_phone}</p>
                <p className="mt-1">
                  {activeOrder.shipping_address}, {activeOrder.shipping_city}
                </p>
              </div>
              <div>
                <p className="font-semibold uppercase text-neutral-500">Status & Payment</p>
                <p className="mt-1">Order Status: {activeOrder.order_status.toUpperCase()}</p>
                <p>
                  Payment: {activeOrder.payment_method.toUpperCase()} (
                  {activeOrder.payment_status.toUpperCase()})
                </p>
                <p>Courier: {activeOrder.courier_name}</p>
                <p>Tracking #: {activeOrder.tracking_number || "Unassigned"}</p>
              </div>
            </div>

            <table className="mt-6 w-full border-t border-b text-left text-xs">
              <thead>
                <tr className="border-b text-neutral-500 uppercase">
                  <th className="py-2">Item</th>
                  <th className="py-2">SKU</th>
                  <th className="py-2">Qty</th>
                  <th className="py-2">Unit</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(activeOrder.items ?? []).map((item: any) => (
                  <tr key={item.id}>
                    <td className="py-2">
                      {item.product_name} ({item.color_name} / {item.size_label})
                    </td>
                    <td className="py-2 font-mono">{item.variant_sku}</td>
                    <td className="py-2">{item.quantity}</td>
                    <td className="py-2">{formatCurrency(Number(item.unit_price))}</td>
                    <td className="py-2 text-right">{formatCurrency(Number(item.line_total))}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-4 flex justify-end text-xs">
              <div className="w-64 space-y-1">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>{formatCurrency(Number(activeOrder.subtotal))}</span>
                </div>
                <div className="flex justify-between">
                  <span>Discount:</span>
                  <span>-{formatCurrency(Number(activeOrder.discount_total))}</span>
                </div>
                <div className="flex justify-between">
                  <span>Shipping:</span>
                  <span>{formatCurrency(Number(activeOrder.shipping_charge))}</span>
                </div>
                <div className="flex justify-between border-t pt-1 text-sm font-semibold">
                  <span>Grand Total:</span>
                  <span>{formatCurrency(Number(activeOrder.grand_total))}</span>
                </div>
              </div>
            </div>

            <div className="no-print mt-6 grid grid-cols-1 gap-4 border-t pt-5 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase">Update Order Status</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {["confirmed", "processing", "shipped", "delivered", "cancelled"].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateStatus(activeOrder.id, st)}
                      className={`rounded border px-2.5 py-1 text-[11px] uppercase ${
                        st === "cancelled" ? "border-red-300 text-red-700" : "border-neutral-300"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={saveShipment} className="space-y-2">
                <p className="text-xs font-semibold uppercase">Courier Tracking & COD</p>
                <input
                  value={courierInput}
                  onChange={(e) => setCourierInput(e.target.value)}
                  placeholder="Courier Name (e.g. TCS, Leopards)"
                  className="w-full border px-2.5 py-1.5 text-xs"
                />
                <div className="flex gap-2">
                  <input
                    value={trackingInput}
                    onChange={(e) => setTrackingInput(e.target.value)}
                    placeholder="Tracking / Waybill #"
                    className="flex-1 border px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="bg-neutral-900 px-3 py-1.5 text-xs text-white uppercase"
                  >
                    Save
                  </button>
                </div>
                {activeOrder.payment_method === "cod" && !activeOrder.cod_collected && (
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch("/api/admin/orders", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          orderId: activeOrder.id,
                          newStatus: activeOrder.order_status,
                          codCollected: true,
                        }),
                      });
                      inspectOrder(activeOrder.order_number);
                      load();
                    }}
                    className="mt-1 border border-emerald-700 px-3 py-1 text-[11px] text-emerald-800 uppercase"
                  >
                    Mark COD Collected
                  </button>
                )}
              </form>

              {activeOrder.payment_status !== "refunded" && (
                <div className="sm:col-span-2 border-t pt-4">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!confirm(`Issue full refund of Rs. ${activeOrder.grand_total} for ${activeOrder.order_number}?`)) return;
                      await fetch("/api/admin/orders", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          issueRefund: {
                            orderId: activeOrder.id,
                            amount: Number(activeOrder.grand_total),
                            reason: "Admin processed refund",
                          },
                        }),
                      });
                      inspectOrder(activeOrder.order_number);
                      load();
                    }}
                    className="border border-red-400 px-3 py-1.5 text-[11px] text-red-700 uppercase"
                  >
                    Process Refund ({formatCurrency(Number(activeOrder.grand_total))})
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
