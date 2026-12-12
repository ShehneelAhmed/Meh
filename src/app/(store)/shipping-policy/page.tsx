import React from "react";
import { formatCurrency } from "@/lib/format";
import { getSiteConfig } from "@/services/settings.service";
import { listShippingZonesWithRates } from "@/services/shipping.service";

export const dynamic = "force-dynamic";

export default async function ShippingPolicyPage() {
  const [config, zones] = await Promise.all([
    getSiteConfig("published"),
    listShippingZonesWithRates(),
  ]);
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
      <h1 className="font-editorial border-b border-neutral-200 pb-6 text-4xl font-medium">
        Shipping Policy
      </h1>
      <p className="mt-6 text-sm leading-relaxed text-neutral-700">{config.pages.shippingPolicy}</p>

      <h2 className="font-editorial mt-10 text-2xl font-medium">Pakistan Delivery Zones</h2>
      <div className="mt-4 space-y-3">
        {zones.map((z: any) => (
          <div key={z.id} className="border border-neutral-200 bg-white p-5 text-sm">
            <p className="font-semibold">{z.name}</p>
            <p className="mt-1 text-neutral-600">
              Standard Fee: {formatCurrency(Number(z.base_charge), config.commerce.currency)} ·
              Free above{" "}
              {formatCurrency(
                Number(z.free_shipping_threshold ?? config.commerce.freeShippingThreshold),
                config.commerce.currency
              )}{" "}
              · Estimated {z.estimated_days}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
