import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/errors";
import { recordAdminAudit } from "@/services/audit.service";
import { listShippingZonesWithRates } from "@/services/shipping.service";

export async function GET() {
  try {
    await requireAdmin("orders.read");
    const zones = await listShippingZonesWithRates();
    return NextResponse.json({ zones });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const ZoneSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().min(2),
  cities: z.array(z.string().min(1)).min(1),
  baseCharge: z.number().nonnegative(),
  freeShippingThreshold: z.number().nonnegative().nullable().optional(),
  estimatedDays: z.string().min(1),
  codAvailable: z.boolean().default(true),
  isActive: z.boolean().default(true),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin("shipping.write");
    const body = ZoneSchema.parse(await req.json());

    let zoneId = body.id;
    if (zoneId) {
      await executeSql(
        `UPDATE shipping_zones
         SET name = ?, cities_json = ?, base_charge = ?, free_shipping_threshold = ?, estimated_days = ?, cod_available = ?, is_active = ?
         WHERE id = ?`,
        [
          body.name,
          JSON.stringify(body.cities),
          body.baseCharge,
          body.freeShippingThreshold ?? null,
          body.estimatedDays,
          body.codAvailable ? 1 : 0,
          body.isActive ? 1 : 0,
          zoneId,
        ]
      );
      await executeSql("DELETE FROM shipping_rates WHERE zone_id = ?", [zoneId]);
    } else {
      const res = await executeSql(
        `INSERT INTO shipping_zones (name, cities_json, base_charge, free_shipping_threshold, estimated_days, cod_available, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          body.name,
          JSON.stringify(body.cities),
          body.baseCharge,
          body.freeShippingThreshold ?? null,
          body.estimatedDays,
          body.codAvailable ? 1 : 0,
          body.isActive ? 1 : 0,
        ]
      );
      zoneId = res.insertId;
    }

    for (const city of body.cities) {
      await executeSql(
        `INSERT INTO shipping_rates (zone_id, city_name, charge, estimated_days, cod_available, is_active)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          zoneId,
          city.trim(),
          body.baseCharge,
          body.estimatedDays,
          body.codAvailable ? 1 : 0,
          body.isActive ? 1 : 0,
        ]
      );
    }

    await recordAdminAudit({
      adminUserId: admin.id,
      action: "shipping.zone_upsert",
      entityType: "shipping_zones",
      entityId: zoneId,
    });

    return NextResponse.json({ ok: true, zoneId });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
