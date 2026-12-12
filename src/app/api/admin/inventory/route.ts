import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/errors";
import {
  adjustVariantStock,
  getInventoryValuation,
  listInventoryItems,
  listInventoryLogs,
} from "@/services/inventory.service";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin("inventory.read");
    const sp = req.nextUrl.searchParams;
    const [items, valuation, logs] = await Promise.all([
      listInventoryItems({
        search: sp.get("q") || undefined,
        lowStockOnly: sp.get("lowStock") === "1",
        outOfStockOnly: sp.get("outOfStock") === "1",
      }),
      getInventoryValuation(),
      listInventoryLogs(60),
    ]);
    return NextResponse.json({ items, valuation, logs });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const AdjustSchema = z.object({
  variantId: z.number().int().positive(),
  mode: z.enum(["add", "remove", "set"]),
  quantity: z.number().int().nonnegative(),
  lowStockThreshold: z.number().int().nonnegative().optional(),
  reason: z.string().max(255).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin("inventory.write");
    const body = AdjustSchema.parse(await req.json());
    const result = await adjustVariantStock({
      variantId: body.variantId,
      mode: body.mode,
      quantity: body.quantity,
      reason: body.reason || "Admin inventory adjustment",
      referenceType: "admin_ui",
      actorUserId: admin.id,
    });
    if (body.lowStockThreshold !== undefined) {
      await executeSql("UPDATE inventory SET low_stock_threshold = ? WHERE variant_id = ?", [
        body.lowStockThreshold,
        body.variantId,
      ]);
    }
    return NextResponse.json({ result });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
