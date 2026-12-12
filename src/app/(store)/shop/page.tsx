import React from "react";
import { CatalogBrowser } from "@/components/store/CatalogBrowser";
import { getSiteConfig } from "@/services/settings.service";

export const dynamic = "force-dynamic";

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const config = await getSiteConfig("published");
  return (
    <CatalogBrowser
      title="Shop All"
      subtitle="The complete minimalist wardrobe collection."
      initialCategory={sp.category}
      initialQuery={sp.q}
      currency={config.commerce.currency}
    />
  );
}
