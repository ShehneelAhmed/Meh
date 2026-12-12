import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetailClient } from "@/components/store/ProductDetailClient";
import { getProductBySlug } from "@/services/catalog.service";
import { getSiteConfig } from "@/services/settings.service";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [product, config] = await Promise.all([
    getProductBySlug(slug, false),
    getSiteConfig("published"),
  ]);
  if (!product) return { title: `Not Found | ${config.brand.name}` };
  return {
    title: product.seo_title || `${product.name} | ${config.brand.name}`,
    description: product.seo_description || product.short_description || config.brand.siteDescription,
    openGraph: {
      title: product.name,
      description: product.short_description || "",
      images: product.images?.[0]?.image_url ? [product.images[0].image_url] : [],
    },
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [product, config] = await Promise.all([
    getProductBySlug(slug, false),
    getSiteConfig("published"),
  ]);

  if (!product || product.status !== "active") {
    notFound();
  }

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    description: product.description || product.short_description,
    offers: {
      "@type": "Offer",
      priceCurrency: config.commerce.currency,
      price: product.sale_price ?? product.original_price,
      availability: product.variants?.some((v: any) => Number(v.quantity_available) > 0)
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <ProductDetailClient product={product} currency={config.commerce.currency} />
    </>
  );
}
