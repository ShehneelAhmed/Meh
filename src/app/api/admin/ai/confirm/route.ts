import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { confirmPendingAiAction } from "@/ai/admin/tools";
import { requireAdmin } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/errors";

const ConfirmSchema = z.object({
  actionLogId: z.number().int().positive(),
  decision: z.enum(["confirm", "reject"]),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin("ai.destructive");
    const body = ConfirmSchema.parse(await req.json());
    const result = await confirmPendingAiAction({
      actionLogId: body.actionLogId,
      decision: body.decision,
      admin,
    });
    return NextResponse.json(result);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
