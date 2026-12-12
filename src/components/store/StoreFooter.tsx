"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useStore } from "@/components/store/StoreContext";
import type { NavigationItemRecord, SiteConfig } from "@/services/settings.service";

export function StoreFooter({
  config,
  navItems,
}: {
  config: SiteConfig;
  navItems: NavigationItemRecord[];
}) {
  const { showToast } = useStore();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const shopLinks = navItems.filter((n) => n.location === "footer_shop");
  const companyLinks = navItems.filter((n) => n.location === "footer_company");
  const legalLinks = navItems.filter((n) => n.location === "footer_legal");

  async function handleSubscribe(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), source: "footer" }),
      });
      if (res.ok) {
        showToast("Subscribed to the journal");
        setEmail("");
      } else {
        showToast("Please enter a valid email address", "error");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <footer className="border-t border-neutral-200 bg-neutral-950 text-stone-200">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-12">
          <div className="md:col-span-4">
            <p className="font-editorial text-3xl font-semibold tracking-tight text-white">
              {config.brand.name}
            </p>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-stone-400">
              {config.footer.aboutBlurb}
            </p>
            <div className="mt-6 space-y-1 text-xs text-stone-400">
              <p>{config.contact.address}</p>
              <p>
                {config.contact.email} · {config.contact.phone}
              </p>
            </div>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-[11px] font-semibold tracking-[0.2em] text-stone-400 uppercase">
              Shop
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {shopLinks.map((item) => (
                <li key={item.id}>
                  <Link href={item.href} className="text-stone-300 transition hover:text-white">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-[11px] font-semibold tracking-[0.2em] text-stone-400 uppercase">
              Client Care
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {companyLinks.map((item) => (
                <li key={item.id}>
                  <Link href={item.href} className="text-stone-300 transition hover:text-white">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-4">
            <h3 className="text-[11px] font-semibold tracking-[0.2em] text-stone-400 uppercase">
              {config.footer.newsletterHeading}
            </h3>
            <p className="mt-3 text-sm text-stone-400">{config.footer.newsletterSubheading}</p>
            <form onSubmit={handleSubscribe} className="mt-4 flex">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                className="w-full border border-stone-700 bg-neutral-900 px-4 py-2.5 text-sm text-white placeholder:text-stone-500 focus:border-stone-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="bg-stone-100 px-5 py-2.5 text-xs font-medium tracking-[0.18em] text-neutral-950 uppercase transition hover:bg-white disabled:opacity-50"
              >
                {submitting ? "..." : "Join"}
              </button>
            </form>
            <div className="mt-6 flex gap-5 text-xs tracking-wider text-stone-400 uppercase">
              {config.social.instagram && (
                <a href={config.social.instagram} target="_blank" rel="noreferrer" className="hover:text-white">
                  Instagram
                </a>
              )}
              {config.social.facebook && (
                <a href={config.social.facebook} target="_blank" rel="noreferrer" className="hover:text-white">
                  Facebook
                </a>
              )}
              {config.social.tiktok && (
                <a href={config.social.tiktok} target="_blank" rel="noreferrer" className="hover:text-white">
                  TikTok
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-stone-800 pt-8 text-xs text-stone-500 sm:flex-row sm:items-center">
          <p>{config.footer.copyrightText}</p>
          <div className="flex flex-wrap gap-5">
            {legalLinks.map((item) => (
              <Link key={item.id} href={item.href} className="hover:text-stone-300">
                {item.label}
              </Link>
            ))}
            <Link href="/admin" className="text-stone-600 hover:text-stone-300">
              Admin Console
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
