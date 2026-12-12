import { NextResponse } from "next/server";
import { queryOne } from "@/db/pool";
import { logger } from "@/lib/logger";

export async function GET() {
  try {
    await queryOne("SELECT 1 AS ok");
    return NextResponse.json({ status: "ok", db: "connected", timestamp: new Date().toISOString() });
  } catch (err: any) {
    logger.error("Health check failed", { message: err?.message });
    return NextResponse.json(
      {
        status: "error",
        db: "disconnected",
        message:
          process.env.NODE_ENV === "production"
            ? "Database connection unavailable"
            : err?.message || "DB error",
      },
      { status: 500 }
    );
  }
}
