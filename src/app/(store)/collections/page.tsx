import React from "react";
import Link from "next/link";
import { listCollections } from "@/services/catalog.service";

export const dynamic = "force-dynamic";

export default async function CollectionsPage() {
  const collections = await listCollections(true);
  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="border-b border-neutral-200 pb-8">
        <h1 className="font-editorial text-4xl font-medium sm:text-5xl">Collections</h1>
        <p className="mt-2 text-sm text-neutral-600">
          Curated seasonal edits designed to work as a cohesive wardrobe.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
        {collections.map((col: any) => (
          <Link
            key={col.id}
            href={`/collections/${col.slug}`}
            className="group border border-neutral-200 bg-white transition hover:border-neutral-900"
          >
            <div className="aspect-[4/3] overflow-hidden bg-stone-100">
              <img
                src={col.image_url || "/images/banners/collection-monochrome.svg"}
                alt={col.name}
                className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
              />
            </div>
            <div className="p-6">
              <h2 className="font-editorial text-2xl font-medium">{col.name}</h2>
              {col.subtitle && <p className="mt-1 text-xs text-neutral-500">{col.subtitle}</p>}
              <p className="mt-3 text-xs font-medium tracking-widest uppercase underline underline-offset-4">
                Explore ({col.product_count} items)
              </p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
