"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore } from "@/components/store/StoreContext";
import { formatCurrency } from "@/lib/format";

export default function AccountPage() {
  const router = useRouter();
  const { showToast } = useStore();
  const [user, setUser] = useState<any>(null);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [returnsList, setReturnsList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [addrForm, setAddrForm] = useState({
    label: "Home",
    fullName: "",
    phone: "",
    city: "Karachi",
    addressLine1: "",
    postalCode: "",
  });
  const [pwdForm, setPwdForm] = useState({ currentPassword: "", newPassword: "" });
  const [retForm, setRetForm] = useState({ orderNumber: "", requestType: "return", reason: "" });

  async function loadAll() {
    setLoading(true);
    try {
      const meRes = await fetch("/api/auth/me", { cache: "no-store" });
      const meData = await meRes.json();
      if (!meData.user) {
        router.push("/login");
        return;
      }
      setUser(meData.user);
      setFullName(meData.user.fullName || "");
      setPhone(meData.user.phone || "");
      setAddresses(meData.addresses ?? []);

      const [ordRes, retRes] = await Promise.all([
        fetch("/api/orders/track", { cache: "no-store" }),
        fetch("/api/account/returns", { cache: "no-store" }),
      ]);
      if (ordRes.ok) {
        const ordData = await ordRes.json();
        setOrders(ordData.orders ?? []);
      }
      if (retRes.ok) {
        const retData = await retRes.json();
        setReturnsList(retData.returns ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName, phone }),
    });
    if (res.ok) showToast("Profile updated");
  }

  async function addAddress(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/account/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...addrForm, isDefault: addresses.length === 0 }),
    });
    const d = await res.json();
    if (res.ok) {
      setAddresses(d.addresses ?? []);
      setAddrForm({ label: "Home", fullName: "", phone: "", city: "Karachi", addressLine1: "", postalCode: "" });
      showToast("Address saved");
    } else {
      showToast(d.error || "Could not save address", "error");
    }
  }

  async function removeAddress(id: number) {
    const res = await fetch(`/api/account/addresses?id=${id}`, { method: "DELETE" });
    const d = await res.json();
    if (res.ok) setAddresses(d.addresses ?? []);
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/account/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pwdForm),
    });
    const d = await res.json();
    if (res.ok) {
      setPwdForm({ currentPassword: "", newPassword: "" });
      showToast("Password updated");
    } else {
      showToast(d.error || "Password update failed", "error");
    }
  }

  async function submitReturn(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/account/returns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(retForm),
    });
    const d = await res.json();
    if (res.ok) {
      showToast("Return / exchange request submitted");
      setRetForm({ orderNumber: "", requestType: "return", reason: "" });
      loadAll();
    } else {
      showToast(d.error || "Could not submit return request", "error");
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  if (loading) {
    return <div className="mx-auto max-w-6xl px-4 py-20 text-sm text-neutral-500">Loading account...</div>;
  }
  if (!user) return null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <h1 className="font-editorial text-4xl font-medium">Welcome, {user.fullName}</h1>
          <p className="mt-1 text-xs text-neutral-500">{user.email}</p>
        </div>
        <div className="flex gap-3">
          <Link
            href="/account/orders"
            className="border border-neutral-900 px-5 py-2.5 text-xs tracking-widest uppercase hover:bg-neutral-100"
          >
            Order History ({orders.length})
          </Link>
          <button
            type="button"
            onClick={logout}
            className="bg-neutral-950 px-5 py-2.5 text-xs tracking-widest text-white uppercase"
          >
            Sign Out
          </button>
        </div>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-6">
          <section className="border border-neutral-200 bg-white p-6">
            <h2 className="font-editorial text-2xl font-medium">Profile Details</h2>
            <form onSubmit={saveProfile} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium uppercase">Full Name</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium uppercase">Phone</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full border border-neutral-300 px-3 py-2 text-sm"
                />
              </div>
              <button type="submit" className="bg-neutral-950 px-6 py-2.5 text-xs tracking-widest text-white uppercase">
                Save Profile
              </button>
            </form>
          </section>

          <section className="border border-neutral-200 bg-white p-6">
            <h2 className="font-editorial text-2xl font-medium">Password</h2>
            <form onSubmit={changePassword} className="mt-4 space-y-4">
              <input
                type="password"
                required
                placeholder="Current password"
                value={pwdForm.currentPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                className="w-full border border-neutral-300 px-3 py-2 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="New password (min 8 chars)"
                value={pwdForm.newPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                className="w-full border border-neutral-300 px-3 py-2 text-sm"
              />
              <button type="submit" className="border border-neutral-900 px-6 py-2.5 text-xs tracking-widest uppercase">
                Update Password
              </button>
            </form>
          </section>
        </div>

        <div className="space-y-8 lg:col-span-6">
          <section className="border border-neutral-200 bg-white p-6">
            <h2 className="font-editorial text-2xl font-medium">Saved Shipping Addresses</h2>
            <div className="mt-4 space-y-3">
              {addresses.map((a) => (
                <div key={a.id} className="flex items-start justify-between border border-neutral-200 p-4 text-sm">
                  <div>
                    <p className="font-medium">
                      {a.label} — {a.full_name}
                    </p>
                    <p className="text-xs text-neutral-600">
                      {a.address_line1}, {a.city} {a.postal_code || ""}
                    </p>
                    <p className="text-xs text-neutral-500">{a.phone}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeAddress(a.id)}
                    className="text-xs text-red-600 underline"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={addAddress} className="mt-5 grid grid-cols-2 gap-3 border-t border-neutral-200 pt-5">
              <input
                required
                placeholder="Label (Home/Office)"
                value={addrForm.label}
                onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
                className="border border-neutral-300 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Recipient Name"
                value={addrForm.fullName}
                onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })}
                className="border border-neutral-300 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Phone"
                value={addrForm.phone}
                onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
                className="border border-neutral-300 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="City (e.g. Lahore)"
                value={addrForm.city}
                onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                className="border border-neutral-300 px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Complete Street Address"
                value={addrForm.addressLine1}
                onChange={(e) => setAddrForm({ ...addrForm, addressLine1: e.target.value })}
                className="col-span-2 border border-neutral-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="col-span-2 bg-neutral-950 py-2.5 text-xs tracking-widest text-white uppercase"
              >
                Add Address
              </button>
            </form>
          </section>

          <section className="border border-neutral-200 bg-white p-6">
            <h2 className="font-editorial text-2xl font-medium">Return & Exchange Requests</h2>
            {returnsList.length > 0 && (
              <div className="mt-3 space-y-2">
                {returnsList.map((r) => (
                  <div key={r.id} className="border border-neutral-200 p-3 text-xs">
                    <span className="font-semibold">{r.order_number}</span> · {r.request_type.toUpperCase()} ·{" "}
                    <span className="uppercase">{r.status}</span>
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={submitReturn} className="mt-4 space-y-3">
              <input
                required
                placeholder="Order Number (delivered orders)"
                value={retForm.orderNumber}
                onChange={(e) => setRetForm({ ...retForm, orderNumber: e.target.value })}
                className="w-full border border-neutral-300 px-3 py-2 text-xs"
              />
              <select
                value={retForm.requestType}
                onChange={(e) => setRetForm({ ...retForm, requestType: e.target.value })}
                className="w-full border border-neutral-300 px-3 py-2 text-xs"
              >
                <option value="return">Return for Refund</option>
                <option value="exchange">Size / Item Exchange</option>
              </select>
              <textarea
                required
                rows={2}
                placeholder="Reason for return or exchange..."
                value={retForm.reason}
                onChange={(e) => setRetForm({ ...retForm, reason: e.target.value })}
                className="w-full border border-neutral-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="border border-neutral-900 px-5 py-2 text-xs tracking-widest uppercase"
              >
                Submit Request
              </button>
            </form>
          </section>
        </div>
      </div>

      {orders.length > 0 && (
        <section className="mt-10 border border-neutral-200 bg-white p-6">
          <h2 className="font-editorial text-2xl font-medium">Recent Orders</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-neutral-200 text-xs text-neutral-500 uppercase">
                <tr>
                  <th className="py-2">Order</th>
                  <th className="py-2">Date</th>
                  <th className="py-2">Status</th>
                  <th className="py-2">Payment</th>
                  <th className="py-2">Total</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {orders.slice(0, 5).map((o) => (
                  <tr key={o.id}>
                    <td className="py-3 font-medium">{o.order_number}</td>
                    <td className="py-3 text-xs text-neutral-500">
                      {new Date(o.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-3 text-xs uppercase">{o.order_status}</td>
                    <td className="py-3 text-xs uppercase">{o.payment_status}</td>
                    <td className="py-3">{formatCurrency(Number(o.grand_total), o.currency)}</td>
                    <td className="py-3 text-right">
                      <Link
                        href={`/track-order?order=${o.order_number}`}
                        className="text-xs underline"
                      >
                        Track
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
