import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProductCard } from "@/components/store/ProductCard";
import { NewsletterBlock } from "@/components/store/NewsletterBlock";
import type { BannerRecord, HomepageSectionRecord } from "@/services/settings.service";

interface HomepageRendererProps {
  sections: HomepageSectionRecord[];
  banners: BannerRecord[];
  categories: any[];
  collections: any[];
  featuredProducts: any[];
  newArrivals: any[];
  bestSellers: any[];
  trendingProducts: any[];
  currency: string;
  isPreview?: boolean;
}

export function HomepageRenderer({
  sections,
  banners,
  categories,
  collections,
  featuredProducts,
  newArrivals,
  bestSellers,
  trendingProducts,
  currency,
  isPreview,
}: HomepageRendererProps) {
  const heroBanner = banners.find((b) => b.placement === "hero");
  const promoBanner = banners.find((b) => b.placement === "promo");

  return (
    <div>
      {sections.map((section) => {
        const cfg = isPreview ? section.draft_config_json : section.config_json;

        if (section.section_type === "hero_banner") {
          const title = heroBanner?.title || section.heading;
          const subtitle = heroBanner?.subtitle || section.subheading;
          const ctaLabel = heroBanner?.cta_label || section.button_label || "Shop Now";
          const ctaHref = heroBanner?.cta_href || section.button_href || "/shop";
          const imgUrl = heroBanner?.image_url || "/images/banners/hero-main.svg";

          return (
            <section key={section.id} className="relative min-h-[76vh] overflow-hidden bg-neutral-950 text-white">
              <img
                src={imgUrl}
                alt={title}
                className="absolute inset-0 h-full w-full object-cover opacity-80"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/10" />
              <div className="relative mx-auto flex min-h-[76vh] max-w-7xl flex-col justify-end px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
                {heroBanner?.badge_text && (
                  <p className="mb-4 text-[11px] font-medium tracking-[0.28em] text-stone-300 uppercase">
                    {heroBanner.badge_text}
                  </p>
                )}
                <h1 className="font-editorial max-w-3xl text-5xl font-medium tracking-tight sm:text-7xl">
                  {title}
                </h1>
                {subtitle && (
                  <p className="mt-5 max-w-xl text-sm leading-relaxed text-stone-200 sm:text-base">
                    {subtitle}
                  </p>
                )}
                <div className="mt-8 flex flex-wrap gap-4">
                  <Link
                    href={ctaHref}
                    className="inline-flex items-center gap-2 bg-stone-50 px-7 py-3.5 text-xs font-medium tracking-[0.2em] text-neutral-950 uppercase transition hover:bg-white"
                  >
                    {ctaLabel}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/collections"
                    className="inline-flex items-center border border-stone-300/60 px-7 py-3.5 text-xs font-medium tracking-[0.2em] text-white uppercase transition hover:bg-white/10"
                  >
                    View Collections
                  </Link>
                </div>
              </div>
            </section>
          );
        }

        if (section.section_type === "categories") {
          const limit = Number(cfg?.limit || 6);
          return (
            <section key={section.id} className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
              <SectionHeader section={section} />
              <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                {categories.slice(0, limit).map((cat) => (
                  <Link
                    key={cat.id}
                    href={`/shop?category=${cat.slug}`}
                    className="group border border-neutral-200 bg-white p-3 transition hover:border-neutral-900"
                  >
                    <div className="aspect-[4/5] overflow-hidden bg-stone-100">
                      <img
                        src={cat.image_url || "/images/catalog/tee-black.svg"}
                        alt={cat.name}
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    </div>
                    <p className="mt-3 text-xs font-medium tracking-wider uppercase">{cat.name}</p>
                    <p className="mt-0.5 text-[11px] text-neutral-500">
                      {cat.product_count} pieces
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          );
        }

        if (section.section_type === "featured_collections") {
          return (
            <section key={section.id} className="border-y border-neutral-200 bg-white py-16">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <SectionHeader section={section} />
                <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
                  {collections.slice(0, 3).map((col) => (
                    <Link
                      key={col.id}
                      href={`/collections/${col.slug}`}
                      className="group relative aspect-[4/3] overflow-hidden bg-neutral-900 text-white"
                    >
                      <img
                        src={col.image_url || "/images/banners/collection-monochrome.svg"}
                        alt={col.name}
                        className="h-full w-full object-cover opacity-85 transition duration-700 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                      <div className="absolute right-6 bottom-6 left-6">
                        <h3 className="font-editorial text-3xl font-medium">{col.name}</h3>
                        {col.subtitle && (
                          <p className="mt-1 text-xs text-stone-300">{col.subtitle}</p>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            </section>
          );
        }

        if (
          section.section_type === "new_arrivals" ||
          section.section_type === "best_sellers" ||
          section.section_type === "trending_products" ||
          section.section_type === "featured_products" ||
          section.section_type === "flash_sale"
        ) {
          const list =
            section.section_type === "new_arrivals"
              ? newArrivals
              : section.section_type === "best_sellers"
              ? bestSellers
              : section.section_type === "trending_products"
              ? trendingProducts
              : featuredProducts;

          return (
            <section key={section.id} className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
              <SectionHeader section={section} />
              <div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-10 lg:grid-cols-4">
                {list.slice(0, Number(cfg?.limit || 4)).map((p) => (
                  <ProductCard key={p.id} product={p} currency={currency} />
                ))}
              </div>
            </section>
          );
        }

        if (section.section_type === "promo_banner") {
          const title = promoBanner?.title || section.heading;
          const sub = promoBanner?.subtitle || section.subheading;
          const img = promoBanner?.image_url || "/images/banners/promo-monochrome.svg";
          const ctaLabel = promoBanner?.cta_label || section.button_label || "Explore";
          const ctaHref = promoBanner?.cta_href || section.button_href || "/shop";

          return (
            <section key={section.id} className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
              <div className="relative overflow-hidden border border-neutral-200 bg-stone-100">
                <div className="grid grid-cols-1 items-center lg:grid-cols-2">
                  <div className="p-10 sm:p-14">
                    {promoBanner?.badge_text && (
                      <p className="text-[11px] font-medium tracking-[0.25em] text-neutral-500 uppercase">
                        {promoBanner.badge_text}
                      </p>
                    )}
                    <h2 className="font-editorial mt-3 text-4xl font-medium sm:text-5xl">
                      {title}
                    </h2>
                    {sub && <p className="mt-4 text-sm leading-relaxed text-neutral-600">{sub}</p>}
                    <Link
                      href={ctaHref}
                      className="mt-7 inline-flex items-center gap-2 bg-neutral-950 px-6 py-3 text-xs tracking-[0.18em] text-white uppercase hover:bg-neutral-800"
                    >
                      {ctaLabel} <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                  <div className="aspect-[16/10] bg-stone-200">
                    <img src={img} alt={title} className="h-full w-full object-cover" />
                  </div>
                </div>
              </div>
            </section>
          );
        }

        if (section.section_type === "testimonials") {
          const items = Array.isArray(cfg?.items) ? (cfg.items as Array<{ quote: string; author: string }>) : [];
          return (
            <section key={section.id} className="border-t border-neutral-200 bg-white py-16">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <SectionHeader section={section} />
                <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
                  {items.map((t, idx) => (
                    <blockquote
                      key={idx}
                      className="flex flex-col justify-between border border-neutral-200 bg-stone-50 p-7"
                    >
                      <p className="font-editorial text-xl leading-relaxed text-neutral-800">
                        “{t.quote}”
                      </p>
                      <footer className="mt-5 text-xs tracking-widest text-neutral-500 uppercase">
                        {t.author}
                      </footer>
                    </blockquote>
                  ))}
                </div>
              </div>
            </section>
          );
        }

        if (section.section_type === "newsletter") {
          return (
            <NewsletterBlock
              key={section.id}
              heading={section.heading}
              subheading={section.subheading || ""}
            />
          );
        }

        if (section.section_type === "custom_content") {
          return (
            <section key={section.id} className="mx-auto max-w-5xl px-4 py-14 text-center sm:px-6">
              <h2 className="font-editorial text-4xl font-medium">{section.heading}</h2>
              {section.subheading && (
                <p className="mx-auto mt-3 max-w-2xl text-sm text-neutral-600">
                  {section.subheading}
                </p>
              )}
              {section.button_label && section.button_href && (
                <Link
                  href={section.button_href}
                  className="mt-6 inline-block border border-neutral-900 px-6 py-3 text-xs tracking-widest uppercase hover:bg-neutral-900 hover:text-white"
                >
                  {section.button_label}
                </Link>
              )}
            </section>
          );
        }

        return null;
      })}
    </div>
  );
}

function SectionHeader({ section }: { section: HomepageSectionRecord }) {
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <h2 className="font-editorial text-3xl font-medium tracking-tight sm:text-4xl">
          {section.heading}
        </h2>
        {section.subheading && (
          <p className="mt-1.5 text-sm text-neutral-600">{section.subheading}</p>
        )}
      </div>
      {section.button_label && section.button_href && (
        <Link
          href={section.button_href}
          className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.18em] uppercase underline underline-offset-4 hover:opacity-70"
        >
          {section.button_label}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}
