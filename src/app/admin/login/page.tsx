"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid administrator credentials");
        return;
      }
      router.push("/admin");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-950 px-4 text-stone-100">
      <div className="w-full max-w-md border border-stone-800 bg-neutral-900 p-8 shadow-2xl">
        <div className="flex items-center gap-2 text-xs tracking-[0.2em] text-stone-400 uppercase">
          <Lock className="h-3.5 w-3.5" /> Protected Operations Console
        </div>
        <h1 className="font-editorial mt-3 text-4xl font-semibold text-white">
          meh. Admin Login
        </h1>
        <p className="mt-2 text-xs text-stone-400">
          Authorized administrators only. All actions are audited.
        </p>

        {error && (
          <div className="mt-5 border border-red-800 bg-red-950/60 px-4 py-3 text-xs text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-stone-300 uppercase">
              Admin Email
            </label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@meh.pk"
              className="mt-1 w-full border border-stone-700 bg-neutral-950 px-3 py-2.5 text-sm text-white focus:border-stone-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-300 uppercase">
              Password
            </label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full border border-stone-700 bg-neutral-950 px-3 py-2.5 text-sm text-white focus:border-stone-400 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-stone-100 py-3.5 text-xs font-semibold tracking-[0.2em] text-neutral-950 uppercase transition hover:bg-white disabled:opacity-50"
          >
            {loading ? "Verifying..." : "Enter Admin Dashboard"}
          </button>
        </form>

        <div className="mt-6 border-t border-stone-800 pt-4 text-center">
          <Link href="/" className="text-xs text-stone-400 hover:text-white">
            ← Return to Storefront
          </Link>
        </div>
      </div>
    </div>
  );
}
