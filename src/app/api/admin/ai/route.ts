import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getAdminAiConversation,
  listAdminAiHistory,
  runAdminAiTurn,
} from "@/ai/admin/agent";
import { requireAdmin } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const admin = await requireAdmin("ai.use");
    const convId = req.nextUrl.searchParams.get("conversationId");
    if (convId) {
      const conversation = await getAdminAiConversation(Number(convId), admin.id);
      return NextResponse.json({ conversation });
    }
    const history = await listAdminAiHistory(admin.id);
    return NextResponse.json(history);
  } catch (err) {
    return apiErrorResponse(err);
  }
}

const ChatSchema = z.object({
  message: z.string().min(1).max(4000),
  conversationId: z.number().int().positive().nullable().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin("ai.use");
    const body = ChatSchema.parse(await req.json());
    const result = await runAdminAiTurn({
      admin,
      message: body.message,
      conversationId: body.conversationId ?? null,
    });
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
