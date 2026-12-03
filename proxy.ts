import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { appUrl } from "@/server/config";
import { isDemoMode } from "@/features/demo/mode";

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (isDemoMode && ["/login", "/register", "/onboarding"].includes(path)) return NextResponse.redirect(appUrl("/app"));
  if (!isDemoMode && (path === "/app" || path.startsWith("/app/") || path === "/onboarding") && !getSessionCookie(request, { cookiePrefix: "smenaos" })) {
    return NextResponse.redirect(appUrl("/login"));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
