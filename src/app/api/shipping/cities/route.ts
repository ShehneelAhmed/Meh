import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/errors";
import { listPakistanCities } from "@/services/shipping.service";

export async function GET() {
  try {
    const cities = await listPakistanCities();
    return NextResponse.json({ cities });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
