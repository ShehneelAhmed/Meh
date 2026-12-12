import { NextRequest, NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/errors";
import { processSafepayWebhook } from "@/services/payment.service";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const sig =
      req.headers.get("x-sfpy-signature") || req.headers.get("x-webhook-signature");
    const result = await processSafepayWebhook({ rawBody, signatureHeader: sig });
    return NextResponse.json(result);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
