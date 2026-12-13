import { NextRequest, NextResponse } from "next/server";

import { isFirebaseAdminConfigured } from "@/lib/firebaseAdmin";
import { getWebSessionFromRequest } from "@/lib/webSession";
import { getWebUserByUid } from "@/lib/webUsers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const session = getWebSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ success: true, user: null });
    }

    if (!isFirebaseAdminConfigured) {
      return NextResponse.json({ success: true, user: null });
    }

    const user = await getWebUserByUid(session.uid);
    return NextResponse.json({ success: true, user });
  } catch (error) {
    console.error("API /api/auth/me error:", error);
    return NextResponse.json({ success: true, user: null });
  }
}
