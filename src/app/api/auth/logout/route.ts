import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/errors";

export async function POST() {
  try {
    await clearSessionCookie("customer");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
