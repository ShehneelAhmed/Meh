import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSession, registerCustomer, setSessionCookie } from "@/lib/auth";
import { apiErrorResponse, AppError } from "@/lib/errors";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";

const RegisterSchema = z.object({
  fullName: z.string().min(2).max(150),
  email: z.string().email().max(191),
  phone: z.string().min(7).max(30).optional(),
  password: z.string().min(8).max(128),
});

export async function POST(req: NextRequest) {
  try {
    if (!verifySameOrigin(req)) throw new AppError("Invalid origin", 403, "CSRF_BLOCKED");
    const ip = getClientIp(req);
    const rl = checkRateLimit(`register:${ip}`, 10, 60_000);
    if (!rl.allowed) throw new AppError("Too many registration attempts", 429, "RATE_LIMITED");

    const body = RegisterSchema.parse(await req.json());
    const user = await registerCustomer(body);
    const session = await createSession({
      userId: user.id,
      scope: "customer",
      ipAddress: ip,
      userAgent: req.headers.get("user-agent") ?? undefined,
    });
    await setSessionCookie("customer", session.rawToken, session.expiresAt);

    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
