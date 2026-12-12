import React from "react";
import Link from "next/link";
import { getSiteConfig } from "@/services/settings.service";

export const dynamic = "force-dynamic";

export default async function AboutPage() {
  const config = await getSiteConfig("published");
  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8">
      <p className="text-xs tracking-[0.25em] text-neutral-500 uppercase">
        About {config.brand.name}
      </p>
      <h1 className="font-editorial mt-3 text-5xl font-medium tracking-tight">
        {config.pages.aboutHeroTitle}
      </h1>
      <div className="mt-8 grid grid-cols-1 gap-10 md:grid-cols-12">
        <div className="space-y-5 text-base leading-relaxed text-neutral-700 md:col-span-7">
          <p>{config.pages.aboutBody}</p>
          <p>{config.footer.aboutBlurb}</p>
          <Link
            href="/shop"
            className="mt-4 inline-block bg-neutral-950 px-7 py-3.5 text-xs tracking-[0.2em] text-white uppercase"
          >
            Explore the Archive
          </Link>
        </div>
        <div className="md:col-span-5">
          <img
            src="/images/banners/collection-linen.svg"
            alt={config.brand.name}
            className="h-full w-full border border-neutral-200 object-cover"
          />
        </div>
      </div>
    </div>
  );
}
