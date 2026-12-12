import React from "react";
import { CatalogBrowser } from "@/components/store/CatalogBrowser";
import { getSiteConfig } from "@/services/settings.service";

export const dynamic = "force-dynamic";

export default async function BestSellersPage() {
  const config = await getSiteConfig("published");
  return (
    <CatalogBrowser
      title="Best Sellers"
      subtitle="Our most-ordered wardrobe staples across Pakistan."
      initialFlags={{ bestSeller: true }}
      currency={config.commerce.currency}
    />
  );
}
