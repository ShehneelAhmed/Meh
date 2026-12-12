"use client";

import React, { useEffect, useState } from "react";
import { formatCurrency } from "@/lib/format";

export default function AdminFinancePage() {
  const [data, setData] = useState<any>(null);
  const [expForm, setExpForm] = useState({
    category: "operations",
    title: "",
    amount: "",
    expenseDate: new Date().toISOString().slice(0, 10),
    notes: "",
  });

  async function load() {
    const res = await fetch("/api/admin/finance", { cache: "no-store" });
    if (res.ok) setData(await res.json());
  }

  useEffect(() => {
    load();
  }, []);

  async function addExpense(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...expForm, amount: Number(expForm.amount) }),
    });
    if (res.ok) {
      setExpForm({ ...expForm, title: "", amount: "", notes: "" });
      load();
    }
  }

  const k = data?.kpis || {};

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-3xl font-semibold">
          Financial Accounting & Profit Reports
        </h1>
        <p className="text-xs text-neutral-500">
          Strict separation of Gross Revenue, Net Revenue, COGS, Gross Profit, Expenses, and Net Profit
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded border bg-white p-4">
          <p className="text-[11px] text-neutral-500 uppercase">Gross Revenue</p>
          <p className="mt-1 text-xl font-semibold">{formatCurrency(k.grossRevenue || 0)}</p>
          <p className="text-[11px] text-neutral-400">Before discounts & refunds</p>
        </div>
        <div className="rounded border bg-white p-4">
          <p className="text-[11px] text-neutral-500 uppercase">Net Revenue</p>
          <p className="mt-1 text-xl font-semibold">{formatCurrency(k.netRevenue || 0)}</p>
          <p className="text-[11px] text-neutral-400">
            Discounts: -{formatCurrency(k.totalDiscounts || 0)} · Refunds: -{formatCurrency(k.totalRefunds || 0)}
          </p>
        </div>
        <div className="rounded border bg-white p-4">
          <p className="text-[11px] text-neutral-500 uppercase">Gross Profit (Net Rev − COGS)</p>
          <p className="mt-1 text-xl font-semibold text-emerald-700">
            {formatCurrency(k.grossProfit || 0)}
          </p>
          <p className="text-[11px] text-neutral-400">COGS: {formatCurrency(k.cogsTotal || 0)}</p>
        </div>
        <div className="rounded border bg-white p-4">
          <p className="text-[11px] text-neutral-500 uppercase">Net Profit (After Expenses)</p>
          <p className="mt-1 text-xl font-semibold">{formatCurrency(k.netProfit || 0)}</p>
          <p className="text-[11px] text-neutral-400">
            Operating Expenses: {formatCurrency(k.totalExpenses || 0)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded border bg-white p-4 text-xs">
          <p className="text-neutral-500 uppercase">COD Pending Collection</p>
          <p className="mt-1 text-lg font-semibold text-amber-700">
            {formatCurrency(k.codPending || 0)}
          </p>
        </div>
        <div className="rounded border bg-white p-4 text-xs">
          <p className="text-neutral-500 uppercase">COD Collected</p>
          <p className="mt-1 text-lg font-semibold text-emerald-700">
            {formatCurrency(k.codCollected || 0)}
          </p>
        </div>
        <div className="rounded border bg-white p-4 text-xs">
          <p className="text-neutral-500 uppercase">Online Payments Settled</p>
          <p className="mt-1 text-lg font-semibold">{formatCurrency(k.onlineCollected || 0)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={addExpense}
          className="space-y-3 rounded border bg-white p-5 lg:col-span-5"
        >
          <h2 className="text-sm font-semibold">Record Business Expense</h2>
          <select
            value={expForm.category}
            onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
            className="w-full border px-3 py-2 text-xs"
          >
            <option value="shipping">Shipping</option>
            <option value="marketing">Marketing</option>
            <option value="packaging">Packaging</option>
            <option value="inventory">Inventory Procurement</option>
            <option value="operations">Operations</option>
            <option value="other">Other</option>
          </select>
          <input
            required
            placeholder="Expense Title"
            value={expForm.title}
            onChange={(e) => setExpForm({ ...expForm, title: e.target.value })}
            className="w-full border px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              type="number"
              placeholder="Amount (PKR)"
              value={expForm.amount}
              onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
              className="border px-3 py-2 text-xs"
            />
            <input
              required
              type="date"
              value={expForm.expenseDate}
              onChange={(e) => setExpForm({ ...expForm, expenseDate: e.target.value })}
              className="border px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            className="w-full bg-neutral-950 py-2.5 text-xs font-medium text-white uppercase"
          >
            Log Expense
          </button>
        </form>

        <div className="rounded border bg-white p-5 lg:col-span-7">
          <h2 className="text-sm font-semibold">Expense Ledger</h2>
          <div className="mt-3 max-h-60 overflow-y-auto text-xs">
            {(data?.expenses ?? []).length === 0 ? (
              <p className="text-neutral-500">No expenses logged yet.</p>
            ) : (
              <table className="w-full text-left">
                <thead className="border-b text-neutral-500 uppercase">
                  <tr>
                    <th className="py-2">Date</th>
                    <th className="py-2">Title</th>
                    <th className="py-2">Category</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.expenses.map((ex: any) => (
                    <tr key={ex.id}>
                      <td className="py-2">{String(ex.expense_date).slice(0, 10)}</td>
                      <td className="py-2 font-medium">{ex.title}</td>
                      <td className="py-2 uppercase">{ex.category}</td>
                      <td className="py-2 text-right">{formatCurrency(Number(ex.amount))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      <div className="rounded border bg-white p-5">
        <h2 className="text-sm font-semibold">Payment Transactions</h2>
        <div className="mt-3 overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead className="border-b text-neutral-500 uppercase">
              <tr>
                <th className="py-2">Order</th>
                <th className="py-2">Provider</th>
                <th className="py-2">Reference</th>
                <th className="py-2">Status</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(data?.transactions ?? []).map((t: any) => (
                <tr key={t.id}>
                  <td className="py-2 font-medium">{t.order_number}</td>
                  <td className="py-2 uppercase">{t.provider}</td>
                  <td className="py-2 font-mono">{t.provider_reference || "—"}</td>
                  <td className="py-2 uppercase">{t.status}</td>
                  <td className="py-2 text-right">{formatCurrency(Number(t.amount), t.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
