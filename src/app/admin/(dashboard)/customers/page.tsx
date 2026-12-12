"use client";

import React, { useEffect, useState } from "react";
import { formatCurrency } from "@/lib/format";

export default function AdminCustomersPage() {
  const [customers, setCustomers] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [selectedOrders, setSelectedOrders] = useState<any[] | null>(null);

  async function load() {
    const qs = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : "";
    const res = await fetch(`/api/admin/customers${qs}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setCustomers(d.customers ?? []);
      setMessages(d.supportMessages ?? []);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  async function viewOrders(customerId: number) {
    const res = await fetch(`/api/admin/customers?customerId=${customerId}`);
    if (res.ok) {
      const d = await res.json();
      setSelectedOrders(d.orders ?? []);
    }
  }

  async function updateMsgStatus(messageId: number, status: string) {
    await fetch("/api/admin/customers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messageId, status }),
    });
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-3xl font-semibold">Customers & Support</h1>
        <p className="text-xs text-neutral-500">
          Customer directory, lifetime spend, order history, and client care inquiries
        </p>
      </div>

      <div className="rounded border border-neutral-200 bg-white p-4">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customers by name, email, or phone..."
          className="w-80 rounded border border-neutral-300 px-3 py-2 text-xs"
        />
      </div>

      <div className="overflow-x-auto rounded border border-neutral-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b bg-stone-50 text-neutral-500 uppercase">
            <tr>
              <th className="p-3">Customer</th>
              <th className="p-3">Phone</th>
              <th className="p-3">Orders</th>
              <th className="p-3">Total Spent</th>
              <th className="p-3">Joined</th>
              <th className="p-3 text-right">History</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {customers.map((c) => (
              <tr key={c.id}>
                <td className="p-3">
                  <p className="font-medium">{c.full_name}</p>
                  <p className="text-neutral-500">{c.email}</p>
                </td>
                <td className="p-3">{c.phone || "—"}</td>
                <td className="p-3">{c.order_count}</td>
                <td className="p-3 font-medium">{formatCurrency(Number(c.total_spent || 0))}</td>
                <td className="p-3 text-neutral-500">
                  {new Date(c.created_at).toLocaleDateString()}
                </td>
                <td className="p-3 text-right">
                  <button
                    type="button"
                    onClick={() => viewOrders(c.id)}
                    className="rounded border px-3 py-1 text-[11px] uppercase"
                  >
                    View Orders
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded border border-neutral-200 bg-white p-5">
        <h2 className="text-sm font-semibold">Client Care Inquiries</h2>
        <div className="mt-3 space-y-3">
          {messages.length === 0 ? (
            <p className="text-xs text-neutral-500">No support messages yet.</p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="border p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    {m.subject} — {m.name} ({m.email})
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="uppercase">{m.status}</span>
                    <button
                      onClick={() => updateMsgStatus(m.id, "resolved")}
                      className="rounded border px-2 py-0.5"
                    >
                      Mark Resolved
                    </button>
                  </div>
                </div>
                <p className="mt-2 text-neutral-600">{m.message}</p>
              </div>
            ))
          )}
        </div>
      </div>

      {selectedOrders && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[80vh] w-full max-w-xl overflow-y-auto rounded bg-white p-6">
            <div className="flex justify-between border-b pb-3">
              <h3 className="font-editorial text-2xl font-semibold">Customer Orders</h3>
              <button onClick={() => setSelectedOrders(null)} className="text-xs underline">
                Close
              </button>
            </div>
            <div className="mt-4 space-y-2 text-xs">
              {selectedOrders.length === 0 ? (
                <p className="text-neutral-500">No orders placed.</p>
              ) : (
                selectedOrders.map((o) => (
                  <div key={o.id} className="flex justify-between border p-3">
                    <span>
                      {o.order_number} · {o.order_status.toUpperCase()}
                    </span>
                    <span className="font-semibold">{formatCurrency(Number(o.grand_total))}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
