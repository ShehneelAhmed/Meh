import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { logger } from "@/lib/logger";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 400, code = "BAD_REQUEST", details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function apiErrorResponse(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json(
      { error: err.message, code: err.code, ...(err.details ? { details: err.details } : {}) },
      { status: err.statusCode }
    );
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: "Validation failed",
        code: "VALIDATION_ERROR",
        details: err.errors.map((e) => ({ path: e.path.join("."), message: e.message })),
      },
      { status: 400 }
    );
  }
  const message = err instanceof Error ? err.message : "Internal server error";
  logger.error("Unhandled API error", { message, stack: err instanceof Error ? err.stack : undefined });
  return NextResponse.json(
    {
      error: process.env.NODE_ENV === "production" ? "Internal server error" : message,
      code: "INTERNAL_ERROR",
    },
    { status: 500 }
  );
}
