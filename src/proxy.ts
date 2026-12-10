import { NextResponse, type NextRequest } from "next/server";

/**
 * Sends signed-out visitors of app pages to sign-in straight from the server, so they do not first download the
 * app and wait for the API to tell it the same thing. It only checks that a session cookie exists: the API still
 * verifies every request, and RequireRole handles an expired cookie.
 */
export function proxy(request: NextRequest) {
  const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL;
  // The cookie is only visible here when the API is served from this origin. The browser demo has no cookie at all.
  const cookieAuth = process.env.NEXT_PUBLIC_DATA_ADAPTER === "api" && (!apiBase || apiBase.startsWith("/"));
  if (!cookieAuth || request.cookies.has("medaudit_session")) return NextResponse.next();
  const login = new URL("/login", request.url);
  login.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/dashboard/:path*", "/cases/:path*", "/documents/:path*", "/new-audit/:path*", "/notifications/:path*", "/reports/:path*", "/settings/:path*", "/admin/:path*", "/welcome"],
};
