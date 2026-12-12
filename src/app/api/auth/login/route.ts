import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticateUser, createSession, setSessionCookie } from "@/lib/auth";
import { apiErrorResponse, AppError } from "@/lib/errors";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    if (!verifySameOrigin(req)) throw new AppError("Invalid origin", 403, "CSRF_BLOCKED");
    const ip = getClientIp(req);
    const rl = checkRateLimit(`cust-login:${ip}`, 15, 60_000);
    if (!rl.allowed) throw new AppError("Too many login attempts", 429, "RATE_LIMITED");

    const body = LoginSchema.parse(await req.json());
    const user = await authenticateUser({
      email: body.email,
      password: body.password,
      scope: "customer",
    });
    const session = await createSession({
      userId: user.id,
      scope: "customer",
      ipAddress: ip,
      userAgent: req.headers.get("user-agent") ?? undefined,
    });
    await setSessionCookie("customer", session.rawToken, session.expiresAt);

    return NextResponse.json({ user });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
