import React from "react";
import { CatalogBrowser } from "@/components/store/CatalogBrowser";
import { getSiteConfig } from "@/services/settings.service";

export const dynamic = "force-dynamic";

export default async function MenPage() {
  const config = await getSiteConfig("published");
  return (
    <CatalogBrowser
      title="Men"
      subtitle="Architectural tees, breathable linen shirts, tailored trousers, and raw denim."
      initialSegment="men"
      currency={config.commerce.currency}
    />
  );
}
