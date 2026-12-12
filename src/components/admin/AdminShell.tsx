"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bot,
  Boxes,
  CreditCard,
  ExternalLink,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Paintbrush,
  Percent,
  Settings,
  Shield,
  ShoppingCart,
  Truck,
  Users,
  X,
} from "lucide-react";
import type { AuthenticatedUser } from "@/lib/auth";

const NAV_ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, perm: "orders.read" },
  { href: "/admin/ai", label: "Gemini AI Agent", icon: Bot, perm: "ai.use" },
  { href: "/admin/products", label: "Products", icon: Package, perm: "products.read" },
  { href: "/admin/inventory", label: "Inventory", icon: Boxes, perm: "inventory.read" },
  { href: "/admin/orders", label: "Orders & Returns", icon: ShoppingCart, perm: "orders.read" },
  { href: "/admin/customers", label: "Customers", icon: Users, perm: "customers.read" },
  { href: "/admin/categories", label: "Categories", icon: FolderTree, perm: "products.read" },
  { href: "/admin/marketing", label: "Discounts & Offers", icon: Percent, perm: "marketing.read" },
  { href: "/admin/finance", label: "Finance & Profit", icon: CreditCard, perm: "finance.read" },
  { href: "/admin/customize", label: "Website Builder", icon: Paintbrush, perm: "customize.read" },
  { href: "/admin/shipping", label: "Shipping (PK)", icon: Truck, perm: "orders.read" },
  { href: "/admin/settings", label: "System Settings", icon: Settings, perm: "settings.write" },
  { href: "/admin/users", label: "Admins & RBAC", icon: Shield, perm: "users.manage" },
];

export function AdminShell({
  admin,
  brandName,
  children,
}: {
  admin: AuthenticatedUser;
  brandName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  async function handleLogout() {
    await fetch("/api/admin/auth/session", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  const navList = (
    <div className="flex h-full flex-col bg-neutral-950 text-stone-200">
      <div className="flex items-center justify-between border-b border-stone-800 px-5 py-4">
        <div>
          <span className="font-editorial text-2xl font-semibold text-white">{brandName}</span>
          <p className="text-[10px] tracking-[0.2em] text-stone-400 uppercase">Admin Suite</p>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="text-stone-400 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.filter(
          (item) =>
            admin.roles.includes("super_admin") ||
            admin.permissions.includes(item.perm)
        ).map((item) => {
          const active =
            item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setSidebarOpen(false)}
              className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-xs font-medium transition ${
                active
                  ? "bg-stone-100 text-neutral-950"
                  : "text-stone-300 hover:bg-stone-900 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-stone-800 p-4 text-xs">
        <p className="font-medium text-white">{admin.fullName}</p>
        <p className="truncate text-[11px] text-stone-400">
          {admin.roles.join(", ") || "Admin"}
        </p>
        <div className="mt-3 flex gap-2">
          <Link
            href="/"
            target="_blank"
            className="flex flex-1 items-center justify-center gap-1.5 rounded border border-stone-700 py-2 text-[11px] text-stone-200 hover:bg-stone-900"
          >
            <ExternalLink className="h-3 w-3" /> Store
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex flex-1 items-center justify-center gap-1.5 rounded bg-stone-800 py-2 text-[11px] text-stone-200 hover:bg-red-900"
          >
            <LogOut className="h-3 w-3" /> Logout
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-stone-100 text-neutral-900">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 lg:block">{navList}</aside>

      {/* Mobile Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-64 max-w-full">{navList}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex h-14 items-center justify-between border-b border-neutral-200 bg-white px-4 lg:hidden">
          <button type="button" onClick={() => setSidebarOpen(true)}>
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-editorial text-xl font-semibold">{brandName} Admin</span>
          <Link href="/admin/ai" className="text-xs font-medium underline">
            AI Agent
          </Link>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
