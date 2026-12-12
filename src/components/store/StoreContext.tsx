"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

interface CartItem {
  cart_item_id: number;
  variant_id: number;
  product_id: number;
  product_name: string;
  product_slug: string;
  variant_sku: string;
  size_code: string;
  color_name: string;
  hex_code: string;
  image_url: string | null;
  quantity: number;
  quantity_available: number;
  unitPrice: number;
  lineTotal: number;
}

interface CartState {
  items: CartItem[];
  subtotal: number;
  discountTotal: number;
  couponApplied: string | null;
  couponError: string | null;
  appliedPromotions: Array<{ name: string; amountSaved: number; couponCode: string | null }>;
  shipping: {
    city: string;
    charge: number;
    freeShippingThreshold: number;
    isFreeShipping: boolean;
    estimatedDays: string;
    codAvailable: boolean;
  };
  taxTotal: number;
  grandTotal: number;
  currency: string;
}

interface StoreContextValue {
  cart: CartState | null;
  cartCount: number;
  wishlistIds: number[];
  toast: { message: string; type: "success" | "error" } | null;
  showToast: (message: string, type?: "success" | "error") => void;
  refreshCart: (city?: string) => Promise<void>;
  addToCart: (variantId: number, quantity?: number) => Promise<boolean>;
  updateCartQty: (variantId: number, quantity: number) => Promise<void>;
  applyCoupon: (couponCode: string | null) => Promise<void>;
  toggleWishlist: (productId: number) => Promise<void>;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartState | null>(null);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const showToast = useCallback((message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast((prev) => (prev?.message === message ? null : prev)), 3500);
  }, []);

  const refreshCart = useCallback(async (city?: string) => {
    try {
      const qs = city ? `?city=${encodeURIComponent(city)}` : "";
      const res = await fetch(`/api/cart${qs}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setCart(data.cart);
      }
    } catch {
      // ignore network jitter
    }
  }, []);

  const refreshWishlist = useCallback(async () => {
    try {
      const res = await fetch("/api/wishlist", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setWishlistIds(data.productIds ?? []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    refreshCart();
    refreshWishlist();
  }, [refreshCart, refreshWishlist]);

  const addToCart = useCallback(
    async (variantId: number, quantity = 1) => {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId, quantity }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not add item to bag", "error");
        return false;
      }
      setCart(data.cart);
      setCartDrawerOpen(true);
      showToast("Added to shopping bag");
      return true;
    },
    [showToast]
  );

  const updateCartQty = useCallback(
    async (variantId: number, quantity: number) => {
      const res = await fetch("/api/cart", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId, quantity }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not update quantity", "error");
        return;
      }
      setCart(data.cart);
    },
    [showToast]
  );

  const applyCoupon = useCallback(
    async (couponCode: string | null) => {
      const res = await fetch("/api/cart", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ couponCode }),
      });
      const data = await res.json();
      if (res.ok) {
        setCart(data.cart);
        if (couponCode && data.cart?.couponError) {
          showToast(data.cart.couponError, "error");
        } else if (couponCode && data.cart?.couponApplied) {
          showToast(`Coupon ${data.cart.couponApplied} applied`);
        }
      }
    },
    [showToast]
  );

  const toggleWishlist = useCallback(
    async (productId: number) => {
      const res = await fetch("/api/wishlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId }),
      });
      const data = await res.json();
      if (res.ok) {
        setWishlistIds(data.productIds ?? []);
        showToast(data.saved ? "Saved to wishlist" : "Removed from wishlist");
      }
    },
    [showToast]
  );

  const cartCount = (cart?.items ?? []).reduce((sum, i) => sum + i.quantity, 0);

  return (
    <StoreContext.Provider
      value={{
        cart,
        cartCount,
        wishlistIds,
        toast,
        showToast,
        refreshCart,
        addToCart,
        updateCartQty,
        applyCoupon,
        toggleWishlist,
        cartDrawerOpen,
        setCartDrawerOpen,
      }}
    >
      {children}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 left-1/2 z-50 -translate-x-1/2 px-5 py-3 text-xs tracking-widest uppercase shadow-xl transition-all ${
            toast.type === "error"
              ? "bg-red-900 text-white"
              : "bg-neutral-900 text-stone-50"
          }`}
        >
          {toast.message}
        </div>
      )}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
