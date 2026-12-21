import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE_NAME } from "@/lib/auth/constants";

const PROTECTED_PREFIXES = ["/admin", "/finance", "/staff"];

/**
 * Pemeriksaan optimistis: bila cookie sesi tidak ada, langsung redirect ke /login.
 * Validasi sesi + role yang sebenarnya tetap dilakukan di server (layout, page,
 * server action) karena proxy tidak mengakses database.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  if (!isProtected) return NextResponse.next();

  const hasSessionCookie = Boolean(request.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!hasSessionCookie) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    "/finance",
    "/finance/:path*",
    "/staff",
    "/staff/:path*",
  ],
};
