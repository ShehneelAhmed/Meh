"use client";

import React, { useEffect, useState } from "react";

export default function AdminUsersPage() {
  const [data, setData] = useState<any>(null);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    roleSlug: "store_manager",
  });

  async function load() {
    const res = await fetch("/api/admin/users", { cache: "no-store" });
    if (res.ok) setData(await res.json());
  }

  useEffect(() => {
    load();
  }, []);

  async function createAdmin(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setForm({ fullName: "", email: "", password: "", roleSlug: "store_manager" });
      load();
    } else {
      const err = await res.json();
      alert(err.error || "Failed to create admin");
    }
  }

  async function toggleActive(userId: number, current: number) {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, isActive: !current }),
    });
    if (!res.ok) {
      const err = await res.json();
      alert(err.error);
    }
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-3xl font-semibold">
          Admin Users, Roles & Audit Logs
        </h1>
        <p className="text-xs text-neutral-500">
          Role-Based Access Control (RBAC) across Super Admin, Store, Inventory, Order, and Marketing Managers
        </p>
      </div>

      <form
        onSubmit={createAdmin}
        className="grid grid-cols-1 gap-3 rounded border bg-white p-5 text-xs sm:grid-cols-5"
      >
        <input
          required
          placeholder="Full Name"
          value={form.fullName}
          onChange={(e) => setForm({ ...form, fullName: e.target.value })}
          className="border px-3 py-2"
        />
        <input
          required
          type="email"
          placeholder="Admin Email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="border px-3 py-2"
        />
        <input
          required
          type="password"
          minLength={8}
          placeholder="Password (8+ chars)"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          className="border px-3 py-2"
        />
        <select
          value={form.roleSlug}
          onChange={(e) => setForm({ ...form, roleSlug: e.target.value })}
          className="border px-3 py-2"
        >
          {(data?.roles ?? []).map((r: any) => (
            <option key={r.id} value={r.slug}>
              {r.name}
            </option>
          ))}
        </select>
        <button type="submit" className="bg-neutral-950 px-4 py-2 text-white uppercase">
          Add Admin
        </button>
      </form>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded border bg-white p-5 text-xs">
          <h2 className="text-sm font-semibold">Administrator Accounts</h2>
          <div className="mt-3 divide-y">
            {(data?.admins ?? []).map((a: any) => (
              <div key={a.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-medium">{a.full_name}</p>
                  <p className="text-neutral-500">
                    {a.email} · {a.role_names}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleActive(a.id, a.is_active)}
                  className={`rounded px-2.5 py-1 uppercase ${
                    a.is_active ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                  }`}
                >
                  {a.is_active ? "Active" : "Disabled"}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded border bg-white p-5 text-xs">
          <h2 className="text-sm font-semibold">Defined Roles & Permission Counts</h2>
          <div className="mt-3 divide-y">
            {(data?.roles ?? []).map((r: any) => (
              <div key={r.id} className="py-2.5">
                <div className="flex justify-between font-medium">
                  <span>{r.name}</span>
                  <span>{r.permission_count} permissions</span>
                </div>
                <p className="text-neutral-500">{r.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded border bg-white p-5 text-xs">
        <h2 className="text-sm font-semibold">Security & Activity Audit Trail</h2>
        <div className="mt-3 max-h-64 divide-y overflow-y-auto">
          {(data?.auditLogs ?? []).map((log: any) => (
            <div key={log.id} className="flex justify-between py-2">
              <span>
                <span className="font-semibold">{log.action}</span> · {log.entity_type} #
                {log.entity_id} by {log.admin_name || "System"}
              </span>
              <span className="text-neutral-400">
                {new Date(log.created_at).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
