import React from "react";
import { HomepageRenderer } from "@/components/store/HomepageRenderer";
import { getCurrentAdmin } from "@/lib/auth";
import { listCategories, listCollections, listProducts } from "@/services/catalog.service";
import {
  getActiveBanners,
  getHomepageSections,
  getSiteConfig,
} from "@/services/settings.service";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string }>;
}) {
  const sp = await searchParams;
  const admin = sp.preview === "draft" ? await getCurrentAdmin() : null;
  const mode = admin ? "draft" : "published";

  const [
    config,
    sections,
    banners,
    categories,
    collections,
    featured,
    newArrivals,
    bestSellers,
    trending,
  ] = await Promise.all([
    getSiteConfig(mode),
    getHomepageSections(mode),
    getActiveBanners(),
    listCategories(true),
    listCollections(true),
    listProducts({ featured: true, limit: 8 }),
    listProducts({ newArrival: true, limit: 8 }),
    listProducts({ bestSeller: true, limit: 8 }),
    listProducts({ trending: true, limit: 8 }),
  ]);

  return (
    <HomepageRenderer
      sections={sections}
      banners={banners}
      categories={categories}
      collections={collections}
      featuredProducts={featured.items}
      newArrivals={newArrivals.items}
      bestSellers={bestSellers.items}
      trendingProducts={trending.items}
      currency={config.commerce.currency}
      isPreview={mode === "draft"}
    />
  );
}
