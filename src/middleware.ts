import { NextRequest, NextResponse } from "next/server";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Enforce same-origin CSRF protection on mutating API endpoints (except signed external webhooks)
  if (
    pathname.startsWith("/api/") &&
    !pathname.startsWith("/api/payments/safepay/webhook") &&
    MUTATING_METHODS.has(req.method)
  ) {
    const origin = req.headers.get("origin");
    if (origin) {
      const host = req.headers.get("host");
      try {
        const originUrl = new URL(origin);
        const appUrl = process.env.NEXT_PUBLIC_APP_URL;
        const appOrigin = appUrl ? new URL(appUrl).origin : null;
        const allowed =
          (host && originUrl.host === host) || (appOrigin && originUrl.origin === appOrigin);
        if (!allowed) {
          return NextResponse.json(
            { error: "Cross-origin request blocked", code: "CSRF_BLOCKED" },
            { status: 403 }
          );
        }
      } catch {
        return NextResponse.json(
          { error: "Invalid origin header", code: "CSRF_BLOCKED" },
          { status: 403 }
        );
      }
    }
  }

  const res = NextResponse.next();
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "SAMEORIGIN");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
