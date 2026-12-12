import React from "react";
import { CatalogBrowser } from "@/components/store/CatalogBrowser";
import { getSiteConfig } from "@/services/settings.service";

export const dynamic = "force-dynamic";

export default async function WomenPage() {
  const config = await getSiteConfig("published");
  return (
    <CatalogBrowser
      title="Women"
      subtitle="Fluid tailoring, column knitwear, and structured outerwear."
      initialSegment="women"
      currency={config.commerce.currency}
    />
  );
}
