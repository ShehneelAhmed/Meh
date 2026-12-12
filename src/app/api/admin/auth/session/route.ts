import { NextResponse } from "next/server";
import { clearSessionCookie, getCurrentAdmin } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/errors";

export async function POST() {
  try {
    await clearSessionCookie("admin");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

export async function GET() {
  try {
    const admin = await getCurrentAdmin();
    return NextResponse.json({ admin });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
