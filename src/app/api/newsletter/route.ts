import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql } from "@/db/pool";
import { apiErrorResponse } from "@/lib/errors";

const SubscribeSchema = z.object({
  email: z.string().email().max(191),
  source: z.string().max(80).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = SubscribeSchema.parse(await req.json());
    const email = body.email.trim().toLowerCase();
    const token = crypto.randomUUID();
    await executeSql(
      `INSERT INTO newsletter_subscribers (email, status, consent_source, unsubscribe_token)
       VALUES (?, 'subscribed', ?, ?)
       ON DUPLICATE KEY UPDATE status = 'subscribed', unsubscribed_at = NULL`,
      [email, body.source || "footer", token]
    );
    return NextResponse.json({ subscribed: true, email }, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const token = req.nextUrl.searchParams.get("token");
    const email = req.nextUrl.searchParams.get("email")?.toLowerCase();
    if (token) {
      await executeSql(
        "UPDATE newsletter_subscribers SET status = 'unsubscribed', unsubscribed_at = NOW() WHERE unsubscribe_token = ?",
        [token]
      );
    } else if (email) {
      await executeSql(
        "UPDATE newsletter_subscribers SET status = 'unsubscribed', unsubscribed_at = NOW() WHERE email = ?",
        [email]
      );
    }
    return NextResponse.json({ unsubscribed: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
