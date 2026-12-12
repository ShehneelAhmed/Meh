"use client";

import React, { useState } from "react";
import { useStore } from "@/components/store/StoreContext";

export function NewsletterBlock({
  heading,
  subheading,
}: {
  heading: string;
  subheading: string;
}) {
  const { showToast } = useStore();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), source: "homepage_section" }),
      });
      if (res.ok) {
        showToast("Thank you for subscribing");
        setEmail("");
      } else {
        showToast("Please enter a valid email address", "error");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6">
      <h2 className="font-editorial text-4xl font-medium tracking-tight">{heading}</h2>
      {subheading && <p className="mt-3 text-sm text-neutral-600">{subheading}</p>}
      <form
        onSubmit={submit}
        className="mx-auto mt-7 flex max-w-md flex-col gap-3 sm:flex-row"
      >
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="flex-1 border border-neutral-300 bg-white px-4 py-3 text-sm focus:border-neutral-900 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="bg-neutral-950 px-7 py-3 text-xs font-medium tracking-[0.18em] text-white uppercase transition hover:bg-neutral-800 disabled:opacity-50"
        >
          {loading ? "Joining..." : "Subscribe"}
        </button>
      </form>
    </section>
  );
}
