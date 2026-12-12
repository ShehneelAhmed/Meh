import React from "react";
import { CustomerAssistantWidget } from "@/components/store/CustomerAssistantWidget";
import { StoreProvider } from "@/components/store/StoreContext";
import { StoreFooter } from "@/components/store/StoreFooter";
import { StoreHeader } from "@/components/store/StoreHeader";
import { getCurrentAdmin } from "@/lib/auth";
import { getNavigationItems, getSiteConfig } from "@/services/settings.service";

export const dynamic = "force-dynamic";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [config, navItems, admin] = await Promise.all([
    getSiteConfig("published"),
    getNavigationItems("published"),
    getCurrentAdmin(),
  ]);

  if (config.commerce.maintenanceMode && !admin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-stone-50 px-6 text-center">
        <p className="font-editorial text-5xl font-semibold">{config.brand.name}</p>
        <p className="mt-4 max-w-md text-sm text-neutral-600">
          {config.commerce.maintenanceMessage}
        </p>
        <p className="mt-8 text-xs text-neutral-400">{config.contact.email}</p>
      </div>
    );
  }

  return (
    <StoreProvider>
      <div className="flex min-h-screen flex-col">
        <StoreHeader config={config} navItems={navItems} />
        <main className="flex-1">{children}</main>
        <StoreFooter config={config} navItems={navItems} />
        <CustomerAssistantWidget
          assistantName={config.ai.customerAssistantName}
          enabled={config.ai.customerAssistantEnabled}
        />
      </div>
    </StoreProvider>
  );
}
