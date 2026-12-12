import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runCustomerFashionAssistant } from "@/ai/customer/agent";
import { apiErrorResponse, AppError } from "@/lib/errors";
import { checkRateLimit, getClientIp } from "@/lib/security";

const AssistantSchema = z.object({
  message: z.string().min(1).max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string().max(2000),
      })
    )
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`cust-ai:${ip}`, 20, 60_000);
    if (!rl.allowed) throw new AppError("Too many assistant requests", 429, "RATE_LIMITED");

    const body = AssistantSchema.parse(await req.json());
    const result = await runCustomerFashionAssistant(body);
    return NextResponse.json(result);
  } catch (err: any) {
    if (err?.message?.includes("GEMINI_API_KEY")) {
      return NextResponse.json(
        { error: err.message, code: "GEMINI_NOT_CONFIGURED" },
        { status: 503 }
      );
    }
    return apiErrorResponse(err);
  }
}
