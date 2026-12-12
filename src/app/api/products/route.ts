import { NextRequest, NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/errors";
import { listFilterMetadata, listProducts } from "@/services/catalog.service";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const data = await listProducts({
      search: sp.get("q") || undefined,
      categorySlug: sp.get("category") || undefined,
      collectionSlug: sp.get("collection") || undefined,
      segment: (sp.get("segment") as any) || undefined,
      minPrice: sp.get("minPrice") ? Number(sp.get("minPrice")) : undefined,
      maxPrice: sp.get("maxPrice") ? Number(sp.get("maxPrice")) : undefined,
      sizeCode: sp.get("size") || undefined,
      colorSlug: sp.get("color") || undefined,
      featured: sp.get("featured") === "1",
      newArrival: sp.get("newArrival") === "1",
      bestSeller: sp.get("bestSeller") === "1",
      trending: sp.get("trending") === "1",
      sort: (sp.get("sort") as any) || "newest",
      page: sp.get("page") ? Number(sp.get("page")) : 1,
      limit: sp.get("limit") ? Number(sp.get("limit")) : 12,
      includeCost: false,
    });
    const metadata = await listFilterMetadata();
    return NextResponse.json({ ...data, metadata });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
