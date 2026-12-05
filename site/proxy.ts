import { NextResponse, type NextRequest } from "next/server";
import { gateOpenFor, isGatedPath, WAITLIST_PATH } from "@/lib/waitlist-gate";

// The templates redirect to the waitlist (R-45). That page records interest. A Vercel preview skips the gate.
export function proxy(request: NextRequest) {
  if (gateOpenFor({ VERCEL_ENV: process.env.VERCEL_ENV }) || !isGatedPath(request.nextUrl.pathname)) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = WAITLIST_PATH;
  url.search = "";
  const response = NextResponse.redirect(url, 307);
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  matcher: ["/templates", "/templates/:path*"],
};
