import React from "react";
import { getSiteConfig } from "@/services/settings.service";

export const dynamic = "force-dynamic";

export default async function FaqPage() {
  const config = await getSiteConfig("published");
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
      <h1 className="font-editorial border-b border-neutral-200 pb-6 text-4xl font-medium sm:text-5xl">
        Frequently Asked Questions
      </h1>
      <div className="mt-10 space-y-6">
        {(config.pages.faqItems ?? []).map((item, idx) => (
          <div key={idx} className="border border-neutral-200 bg-white p-6">
            <h2 className="text-base font-semibold">{item.question}</h2>
            <p className="mt-2 text-sm leading-relaxed text-neutral-600">{item.answer}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
