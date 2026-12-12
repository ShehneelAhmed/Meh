import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeSql } from "@/db/pool";
import { apiErrorResponse, AppError } from "@/lib/errors";
import { checkRateLimit, getClientIp } from "@/lib/security";

const ContactSchema = z.object({
  name: z.string().min(2).max(150),
  email: z.string().email().max(191),
  phone: z.string().max(30).optional(),
  subject: z.string().min(2).max(200),
  message: z.string().min(10).max(4000),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`contact:${ip}`, 5, 60_000);
    if (!rl.allowed) throw new AppError("Too many messages sent", 429, "RATE_LIMITED");

    const body = ContactSchema.parse(await req.json());
    await executeSql(
      `INSERT INTO contact_messages (name, email, phone, subject, message)
       VALUES (?, ?, ?, ?, ?)`,
      [
        body.name.trim(),
        body.email.trim().toLowerCase(),
        body.phone?.trim() || null,
        body.subject.trim(),
        body.message.trim(),
      ]
    );
    return NextResponse.json({ submitted: true }, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
