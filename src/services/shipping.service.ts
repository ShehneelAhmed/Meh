import { executeSql, queryOne, queryRows } from "@/db/pool";
import { env } from "@/lib/env";
import { safeJsonParse } from "@/lib/format";
import { getSiteConfig } from "@/services/settings.service";

export interface ShippingQuote {
  city: string;
  charge: number;
  freeShippingThreshold: number;
  isFreeShipping: boolean;
  estimatedDays: string;
  codAvailable: boolean;
  zoneName: string;
}

export interface CourierAdapter {
  name: string;
  createWaybill(params: {
    orderNumber: string;
    customerName: string;
    phone: string;
    city: string;
    address: string;
    codAmount: number;
  }): Promise<{ trackingNumber: string | null; courierName: string; mode: string }>;
}

class ManualPakistanCourierAdapter implements CourierAdapter {
  name = "Manual Pakistan Dispatch";
  async createWaybill() {
    // Does not invent fake courier tracking numbers; awaits real courier airway bill entry by admin.
    return {
      trackingNumber: null,
      courierName: "Standard Pakistan Courier",
      mode: "manual",
    };
  }
}

class TcsCourierAdapter implements CourierAdapter {
  name = "TCS Pakistan";
  async createWaybill(params: {
    orderNumber: string;
    customerName: string;
    phone: string;
    city: string;
    address: string;
    codAmount: number;
  }) {
    if (!env.courier.tcsApiKey) {
      return new ManualPakistanCourierAdapter().createWaybill();
    }
    // Live TCS API integration hook when TCS_API_KEY is configured in production
    return {
      trackingNumber: null,
      courierName: `TCS (${params.city})`,
      mode: "configured_pending_awb",
    };
  }
}

export function getCourierAdapter(): CourierAdapter {
  if (env.courier.provider === "tcs") return new TcsCourierAdapter();
  return new ManualPakistanCourierAdapter();
}

export async function calculateShippingQuote(params: {
  city: string;
  subtotalAfterDiscount: number;
  forceFreeShipping?: boolean;
}): Promise<ShippingQuote> {
  const siteConfig = await getSiteConfig("published");
  const normalizedCity = params.city.trim();

  const rateRow = await queryOne<any>(
    `SELECT sr.*, sz.name AS zone_name, sz.free_shipping_threshold
     FROM shipping_rates sr
     INNER JOIN shipping_zones sz ON sz.id = sr.zone_id
     WHERE LOWER(sr.city_name) = LOWER(?) AND sr.is_active = 1 AND sz.is_active = 1
     LIMIT 1`,
    [normalizedCity]
  );

  let baseCharge = siteConfig.commerce.defaultShippingCharge;
  let threshold = siteConfig.commerce.freeShippingThreshold;
  let estimatedDays = "3-5 business days";
  let codAvailable = siteConfig.commerce.codEnabled;
  let zoneName = "Standard Nationwide";

  if (rateRow) {
    baseCharge = Number(rateRow.charge);
    threshold =
      rateRow.free_shipping_threshold != null
        ? Number(rateRow.free_shipping_threshold)
        : siteConfig.commerce.freeShippingThreshold;
    estimatedDays = rateRow.estimated_days;
    codAvailable = Boolean(rateRow.cod_available) && siteConfig.commerce.codEnabled;
    zoneName = rateRow.zone_name;
  } else {
    const defaultZone = await queryOne<any>(
      "SELECT * FROM shipping_zones WHERE is_active = 1 ORDER BY base_charge DESC LIMIT 1"
    );
    if (defaultZone) {
      baseCharge = Number(defaultZone.base_charge);
      threshold =
        defaultZone.free_shipping_threshold != null
          ? Number(defaultZone.free_shipping_threshold)
          : siteConfig.commerce.freeShippingThreshold;
      estimatedDays = defaultZone.estimated_days;
      codAvailable = Boolean(defaultZone.cod_available) && siteConfig.commerce.codEnabled;
      zoneName = defaultZone.name;
    }
  }

  const qualifiesForFree =
    Boolean(params.forceFreeShipping) ||
    (threshold > 0 && params.subtotalAfterDiscount >= threshold);

  return {
    city: normalizedCity || "Karachi",
    charge: qualifiesForFree ? 0 : baseCharge,
    freeShippingThreshold: threshold,
    isFreeShipping: qualifiesForFree,
    estimatedDays,
    codAvailable,
    zoneName,
  };
}

export async function listShippingZonesWithRates() {
  const zones = await queryRows<any>("SELECT * FROM shipping_zones ORDER BY base_charge ASC");
  const rates = await queryRows<any>("SELECT * FROM shipping_rates ORDER BY city_name ASC");
  return zones.map((z) => ({
    ...z,
    cities: safeJsonParse<string[]>(z.cities_json, []),
    rates: rates.filter((r) => r.zone_id === z.id),
  }));
}

export async function listPakistanCities(): Promise<string[]> {
  const rows = await queryRows<{ city_name: string }>(
    "SELECT DISTINCT city_name FROM shipping_rates WHERE is_active = 1 ORDER BY city_name ASC"
  );
  if (rows.length > 0) return rows.map((r) => r.city_name);
  return ["Karachi", "Lahore", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar", "Quetta"];
}

export async function updateShipmentRecord(params: {
  orderId: number;
  courierName?: string;
  trackingNumber?: string;
  shipmentStatus?:
    | "pending"
    | "packed"
    | "dispatched"
    | "in_transit"
    | "out_for_delivery"
    | "delivered"
    | "failed_delivery"
    | "returned";
  codCollected?: boolean;
  shippingCostActual?: number;
  note?: string;
}) {
  const current = await queryOne<any>("SELECT * FROM shipping WHERE order_id = ? LIMIT 1", [
    params.orderId,
  ]);
  const history = safeJsonParse<Array<Record<string, unknown>>>(current?.history_json, []);
  if (params.shipmentStatus || params.note) {
    history.push({
      status: params.shipmentStatus ?? current?.shipment_status ?? "pending",
      note: params.note ?? "Shipment updated",
      at: new Date().toISOString(),
    });
  }

  await executeSql(
    `UPDATE shipping
     SET courier_name = COALESCE(?, courier_name),
         tracking_number = COALESCE(?, tracking_number),
         shipment_status = COALESCE(?, shipment_status),
         cod_collected = COALESCE(?, cod_collected),
         cod_collected_at = CASE WHEN ? = 1 THEN COALESCE(cod_collected_at, NOW()) ELSE cod_collected_at END,
         shipping_cost_actual = COALESCE(?, shipping_cost_actual),
         history_json = ?
     WHERE order_id = ?`,
    [
      params.courierName ?? null,
      params.trackingNumber ?? null,
      params.shipmentStatus ?? null,
      params.codCollected !== undefined ? (params.codCollected ? 1 : 0) : null,
      params.codCollected ? 1 : 0,
      params.shippingCostActual ?? null,
      JSON.stringify(history),
      params.orderId,
    ]
  );
}
