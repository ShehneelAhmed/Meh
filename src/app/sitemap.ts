import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { listCategories, listCollections, listProducts } from "@/services/catalog.service";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env.appUrl.replace(/\/$/, "");
  const staticRoutes = [
    "",
    "/shop",
    "/men",
    "/women",
    "/kids",
    "/new-arrivals",
    "/best-sellers",
    "/collections",
    "/about",
    "/contact",
    "/faq",
    "/shipping-policy",
    "/return-policy",
    "/privacy-policy",
    "/terms",
  ].map((route) => ({
    url: `${base}${route}`,
    lastModified: new Date(),
  }));

  try {
    const [products, categories, collections] = await Promise.all([
      listProducts({ limit: 500, status: "active" }),
      listCategories(true),
      listCollections(true),
    ]);

    const productUrls = products.items.map((p: any) => ({
      url: `${base}/product/${p.slug}`,
      lastModified: new Date(p.created_at || Date.now()),
    }));

    const categoryUrls = categories.map((c: any) => ({
      url: `${base}/shop?category=${c.slug}`,
      lastModified: new Date(),
    }));

    const collectionUrls = collections.map((col: any) => ({
      url: `${base}/collections/${col.slug}`,
      lastModified: new Date(),
    }));

    return [...staticRoutes, ...productUrls, ...categoryUrls, ...collectionUrls];
  } catch {
    return staticRoutes;
  }
}
