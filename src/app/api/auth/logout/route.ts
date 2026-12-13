import { NextResponse } from "next/server";

import { clearWebSessionCookie } from "@/lib/webSession";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const response = NextResponse.json({
    success: true,
    message: "Signed out successfully.",
  });
  clearWebSessionCookie(response);
  return response;
}
