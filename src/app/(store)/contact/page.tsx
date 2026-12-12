"use client";

import React, { useState } from "react";
import { useStore } from "@/components/store/StoreContext";

export default function ContactPage() {
  const { showToast } = useStore();
  const [form, setForm] = useState({ name: "", email: "", phone: "", subject: "", message: "" });
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || "Could not send message", "error");
        return;
      }
      setForm({ name: "", email: "", phone: "", subject: "", message: "" });
      showToast("Your message has been sent to client care");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="border-b border-neutral-200 pb-6">
        <h1 className="font-editorial text-4xl font-medium sm:text-5xl">Contact Us</h1>
        <p className="mt-2 text-sm text-neutral-600">
          Questions about sizing, orders, or wholesale collaborations? Write to our studio team.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-10 md:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-4 border border-neutral-200 bg-white p-7 md:col-span-7"
        >
          <input
            required
            placeholder="Full Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full border border-neutral-300 px-3 py-2.5 text-sm"
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <input
              required
              type="email"
              placeholder="Email Address"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="border border-neutral-300 px-3 py-2.5 text-sm"
            />
            <input
              placeholder="Phone (+92...)"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="border border-neutral-300 px-3 py-2.5 text-sm"
            />
          </div>
          <input
            required
            placeholder="Subject"
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
            className="w-full border border-neutral-300 px-3 py-2.5 text-sm"
          />
          <textarea
            required
            rows={5}
            placeholder="How can we help?"
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
            className="w-full border border-neutral-300 px-3 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={submitting}
            className="bg-neutral-950 px-7 py-3.5 text-xs font-medium tracking-[0.2em] text-white uppercase"
          >
            {submitting ? "Sending..." : "Send Message"}
          </button>
        </form>

        <div className="space-y-5 border border-neutral-200 bg-white p-7 text-sm md:col-span-5">
          <h2 className="font-editorial text-2xl font-medium">Studio & Client Care</h2>
          <p className="text-neutral-600">
            Plot 14-C, Lane 4, Bukhari Commercial, DHA Phase 6, Karachi, Pakistan
          </p>
          <p className="text-neutral-600">Email: care@meh.pk</p>
          <p className="text-neutral-600">Mon – Sat, 10:00 AM – 8:00 PM PKT</p>
        </div>
      </div>
    </div>
  );
}
