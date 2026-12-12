import React from "react";
import { CatalogBrowser } from "@/components/store/CatalogBrowser";
import { getSiteConfig } from "@/services/settings.service";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const sp = await searchParams;
  const config = await getSiteConfig("published");
  return (
    <CatalogBrowser
      title={sp.q ? `Search: "${sp.q}"` : "Search Catalog"}
      subtitle="Find garments by fabric, silhouette, color, or SKU."
      initialQuery={sp.q || ""}
      currency={config.commerce.currency}
    />
  );
}
