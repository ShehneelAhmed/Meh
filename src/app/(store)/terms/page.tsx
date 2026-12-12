import React from "react";
import { getSiteConfig } from "@/services/settings.service";

export const dynamic = "force-dynamic";

export default async function TermsPage() {
  const config = await getSiteConfig("published");
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
      <h1 className="font-editorial border-b border-neutral-200 pb-6 text-4xl font-medium">
        Terms & Conditions
      </h1>
      <div className="mt-6 space-y-4 border border-neutral-200 bg-white p-8 text-sm leading-relaxed text-neutral-700">
        <p>{config.pages.termsConditions}</p>
        <p>{config.footer.copyrightText}</p>
      </div>
    </div>
  );
}
