"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart, Menu, Search, ShoppingBag, User, X, Trash2, Plus, Minus } from "lucide-react";
import { useStore } from "@/components/store/StoreContext";
import { formatCurrency } from "@/lib/format";
import type { NavigationItemRecord, SiteConfig } from "@/services/settings.service";

export function StoreHeader({
  config,
  navItems,
  isPreview,
}: {
  config: SiteConfig;
  navItems: NavigationItemRecord[];
  isPreview?: boolean;
}) {
  const router = useRouter();
  const { cart, cartCount, wishlistIds, cartDrawerOpen, setCartDrawerOpen, updateCartQty } =
    useStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const headerNav = navItems.filter((n) => n.location === "header");

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!searchTerm.trim()) return;
    setSearchOpen(false);
    router.push(`/search?q=${encodeURIComponent(searchTerm.trim())}`);
  }

  return (
    <>
      {isPreview && (
        <div className="bg-amber-900 px-4 py-1.5 text-center text-[11px] font-medium tracking-widest text-amber-50 uppercase">
          Draft Preview Mode — Changes shown here are not published until you click Publish in Admin Customize
        </div>
      )}

      {config.announcementBar.enabled && (
        <div
          style={{
            backgroundColor: config.announcementBar.bgColor,
            color: config.announcementBar.textColor,
          }}
          className="px-4 py-2 text-center text-[11px] tracking-[0.18em] uppercase"
        >
          <span>{config.announcementBar.text}</span>
          {config.announcementBar.linkHref && config.announcementBar.linkLabel && (
            <Link
              href={config.announcementBar.linkHref}
              className="ml-3 underline underline-offset-4 hover:opacity-80"
            >
              {config.announcementBar.linkLabel}
            </Link>
          )}
        </div>
      )}

      <header
        style={{
          backgroundColor: "var(--brand-surface)",
          color: "var(--brand-text)",
        }}
        className="sticky top-0 z-40 border-b border-neutral-200/80 backdrop-blur-md"
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileOpen(true)}
              className="p-2 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link href="/" className="flex items-center gap-2.5">
              {config.brand.logoUrl ? (
                <img
                  src={config.brand.logoUrl}
                  alt={config.brand.name}
                  className="h-8 w-auto object-contain"
                />
              ) : (
                <span className="font-editorial text-3xl font-semibold tracking-tight">
                  {config.brand.name}
                </span>
              )}
              <span className="sr-only">{config.brand.name}</span>
            </Link>
          </div>

          <nav className="hidden items-center gap-7 lg:flex">
            {headerNav.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="text-xs font-medium tracking-[0.16em] uppercase opacity-80 transition hover:opacity-100"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-4">
            <button
              type="button"
              aria-label="Search catalog"
              onClick={() => setSearchOpen((prev) => !prev)}
              className="p-2 opacity-80 transition hover:opacity-100"
            >
              <Search className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>

            <Link
              href="/account"
              aria-label="Customer account"
              className="p-2 opacity-80 transition hover:opacity-100"
            >
              <User className="h-4 w-4 sm:h-5 sm:w-5" />
            </Link>

            <Link
              href="/wishlist"
              aria-label="Wishlist"
              className="relative p-2 opacity-80 transition hover:opacity-100"
            >
              <Heart className="h-4 w-4 sm:h-5 sm:w-5" />
              {wishlistIds.length > 0 && (
                <span className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-neutral-900 text-[10px] font-medium text-white">
                  {wishlistIds.length}
                </span>
              )}
            </Link>

            <button
              type="button"
              aria-label="Shopping bag"
              onClick={() => setCartDrawerOpen(true)}
              className="relative p-2 opacity-80 transition hover:opacity-100"
            >
              <ShoppingBag className="h-4 w-4 sm:h-5 sm:w-5" />
              {cartCount > 0 && (
                <span className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-neutral-900 text-[10px] font-medium text-white">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {searchOpen && (
          <div className="border-t border-neutral-200 bg-white px-4 py-4">
            <form onSubmit={handleSearchSubmit} className="mx-auto flex max-w-3xl items-center gap-3">
              <Search className="h-4 w-4 text-neutral-400" />
              <input
                type="search"
                autoFocus
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search tees, hoodies, linen shirts, trousers..."
                className="w-full border-0 bg-transparent text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
              />
              <button
                type="submit"
                className="bg-neutral-900 px-5 py-2 text-xs tracking-widest text-white uppercase"
              >
                Search
              </button>
              <button
                type="button"
                aria-label="Close search"
                onClick={() => setSearchOpen(false)}
                className="p-1 text-neutral-500"
              >
                <X className="h-4 w-4" />
              </button>
            </form>
          </div>
        )}
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative flex w-80 max-w-full flex-col bg-white p-6 text-neutral-900 shadow-2xl">
            <div className="mb-8 flex items-center justify-between">
              <span className="font-editorial text-2xl font-semibold">{config.brand.name}</span>
              <button type="button" onClick={() => setMobileOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex flex-col gap-4">
              {headerNav.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="border-b border-neutral-100 pb-3 text-xs tracking-[0.18em] uppercase"
                >
                  {item.label}
                </Link>
              ))}
              <Link
                href="/track-order"
                onClick={() => setMobileOpen(false)}
                className="border-b border-neutral-100 pb-3 text-xs tracking-[0.18em] uppercase"
              >
                Track Order
              </Link>
              <Link
                href="/account"
                onClick={() => setMobileOpen(false)}
                className="pb-3 text-xs tracking-[0.18em] uppercase"
              >
                My Account
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Slide-out Cart Drawer */}
      {cartDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setCartDrawerOpen(false)}
          />
          <aside className="relative flex h-full w-full max-w-md flex-col bg-white text-neutral-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-5">
              <h2 className="font-editorial text-2xl font-medium">
                Shopping Bag ({cartCount})
              </h2>
              <button
                type="button"
                aria-label="Close bag"
                onClick={() => setCartDrawerOpen(false)}
                className="p-1 text-neutral-500 hover:text-neutral-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {!cart || cart.items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <ShoppingBag className="mb-4 h-10 w-10 text-neutral-300" />
                  <p className="text-sm text-neutral-500">Your shopping bag is currently empty.</p>
                  <Link
                    href="/shop"
                    onClick={() => setCartDrawerOpen(false)}
                    className="mt-5 bg-neutral-900 px-6 py-3 text-xs tracking-[0.18em] text-white uppercase"
                  >
                    Explore Collection
                  </Link>
                </div>
              ) : (
                <div className="space-y-5">
                  {cart.items.map((item) => (
                    <div
                      key={item.variant_id}
                      className="flex gap-4 border-b border-neutral-100 pb-5"
                    >
                      <img
                        src={item.image_url || "/images/catalog/tee-black.svg"}
                        alt={item.product_name}
                        className="h-24 w-20 bg-stone-100 object-cover"
                      />
                      <div className="flex flex-1 flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/product/${item.product_slug}`}
                              onClick={() => setCartDrawerOpen(false)}
                              className="text-sm font-medium hover:underline"
                            >
                              {item.product_name}
                            </Link>
                            <button
                              type="button"
                              aria-label="Remove item"
                              onClick={() => updateCartQty(item.variant_id, 0)}
                              className="text-neutral-400 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="mt-1 text-xs text-neutral-500">
                            {item.color_name} · Size {item.size_code}
                          </p>
                        </div>
                        <div className="mt-3 flex items-center justify-between">
                          <div className="flex items-center border border-neutral-300">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              onClick={() => updateCartQty(item.variant_id, item.quantity - 1)}
                              className="px-2 py-1 text-neutral-600 hover:bg-neutral-100"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="px-3 text-xs font-medium">{item.quantity}</span>
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              onClick={() => updateCartQty(item.variant_id, item.quantity + 1)}
                              className="px-2 py-1 text-neutral-600 hover:bg-neutral-100"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                          <span className="text-sm font-medium">
                            {formatCurrency(item.lineTotal, cart.currency)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cart && cart.items.length > 0 && (
              <div className="border-t border-neutral-200 bg-stone-50 px-6 py-5">
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-neutral-600">
                    <span>Subtotal</span>
                    <span>{formatCurrency(cart.subtotal, cart.currency)}</span>
                  </div>
                  {cart.discountTotal > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount</span>
                      <span>-{formatCurrency(cart.discountTotal, cart.currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 text-base font-medium text-neutral-900">
                    <span>Estimated Total</span>
                    <span>{formatCurrency(cart.grandTotal, cart.currency)}</span>
                  </div>
                  <p className="text-[11px] text-neutral-500">
                    Shipping ({cart.shipping.isFreeShipping ? "FREE" : formatCurrency(cart.shipping.charge)}) calculated at checkout.
                  </p>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <Link
                    href="/cart"
                    onClick={() => setCartDrawerOpen(false)}
                    className="border border-neutral-900 py-3 text-center text-xs tracking-[0.16em] uppercase hover:bg-neutral-100"
                  >
                    View Bag
                  </Link>
                  <Link
                    href="/checkout"
                    onClick={() => setCartDrawerOpen(false)}
                    className="bg-neutral-900 py-3 text-center text-xs tracking-[0.16em] text-white uppercase hover:bg-neutral-800"
                  >
                    Checkout
                  </Link>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
