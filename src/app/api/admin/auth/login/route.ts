import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticateUser, createSession, setSessionCookie } from "@/lib/auth";
import { apiErrorResponse, AppError } from "@/lib/errors";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";

const AdminLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    if (!verifySameOrigin(req)) throw new AppError("Invalid origin", 403, "CSRF_BLOCKED");
    const ip = getClientIp(req);
    const rl = checkRateLimit(`admin-login:${ip}`, 10, 60_000);
    if (!rl.allowed) throw new AppError("Too many admin login attempts", 429, "RATE_LIMITED");

    const body = AdminLoginSchema.parse(await req.json());
    const admin = await authenticateUser({
      email: body.email,
      password: body.password,
      scope: "admin",
    });

    const session = await createSession({
      userId: admin.id,
      scope: "admin",
      ipAddress: ip,
      userAgent: req.headers.get("user-agent") ?? undefined,
    });
    await setSessionCookie("admin", session.rawToken, session.expiresAt);

    return NextResponse.json({ admin });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
