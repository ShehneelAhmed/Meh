import React from "react";
import { CatalogBrowser } from "@/components/store/CatalogBrowser";
import { getSiteConfig } from "@/services/settings.service";

export const dynamic = "force-dynamic";

export default async function KidsPage() {
  const config = await getSiteConfig("published");
  return (
    <CatalogBrowser
      title="Kids"
      subtitle="Organic cotton everyday staples built for comfort and movement."
      initialSegment="kids"
      currency={config.commerce.currency}
    />
  );
}
