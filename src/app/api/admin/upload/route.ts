import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { apiErrorResponse, AppError } from "@/lib/errors";
import { getStorageAdapter } from "@/services/storage.service";

export async function POST(req: NextRequest) {
  try {
    await requireAdmin("products.write");
    const formData = await req.formData();
    const file = formData.get("file");
    const folder = String(formData.get("folder") || "catalog");

    if (!file || !(file instanceof File)) {
      throw new AppError("No image file provided", 400, "NO_FILE");
    }
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const result = await getStorageAdapter().uploadImage(buffer, file.type, folder);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
