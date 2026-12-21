import { NextResponse, type NextRequest } from "next/server";

/**
 * Lets the browser pass its session token in the URL when both cookies and
 * request headers are removed by a preview proxy. The parameter is converted to
 * a request header so every API route can read it from one place.
 * This file never redirects: a request without a cookie may still be signed in.
 */
export function middleware(req: NextRequest) {
  const mt = req.nextUrl.searchParams.get("mt");
  if (!mt) return NextResponse.next();
  const headers = new Headers(req.headers);
  if (!headers.has("x-montage-session")) headers.set("x-montage-session", mt);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/api/:path*"],
};
