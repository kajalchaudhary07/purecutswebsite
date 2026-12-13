import { NextRequest, NextResponse } from "next/server";

import { isPortalKeyMatch, setAdminGateCookie } from "@/lib/adminSession";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = request.nextUrl.searchParams.get("access");
  if (!isPortalKeyMatch(access)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const targetUrl = new URL("/dashboard", request.nextUrl.origin);
  const res = NextResponse.redirect(targetUrl, 303);
  setAdminGateCookie(res);
  return res;
}
