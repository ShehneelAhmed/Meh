import React from "react";
import { notFound } from "next/navigation";
import { queryOne } from "@/db/pool";
import { CatalogBrowser } from "@/components/store/CatalogBrowser";
import { getSiteConfig } from "@/services/settings.service";

export const dynamic = "force-dynamic";

export default async function CollectionDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const col = await queryOne<any>(
    "SELECT * FROM collections WHERE slug = ? AND is_visible = 1 LIMIT 1",
    [slug]
  );
  if (!col) notFound();
  const config = await getSiteConfig("published");

  return (
    <CatalogBrowser
      title={col.name}
      subtitle={col.description || col.subtitle}
      initialCollection={col.slug}
      currency={config.commerce.currency}
    />
  );
}
