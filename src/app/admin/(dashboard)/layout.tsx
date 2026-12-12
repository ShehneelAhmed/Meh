import React from "react";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { getCurrentAdmin } from "@/lib/auth";
import { getSiteConfig } from "@/services/settings.service";

export const dynamic = "force-dynamic";

export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    redirect("/admin/login");
  }
  const config = await getSiteConfig("published");

  return (
    <AdminShell admin={admin} brandName={config.brand.name}>
      {children}
    </AdminShell>
  );
}
