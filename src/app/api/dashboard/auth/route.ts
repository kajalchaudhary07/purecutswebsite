import { NextRequest, NextResponse } from "next/server";

import {
  clearAdminGateCookie,
  clearAdminSessionCookie,
  setAdminGateCookie,
  setAdminSessionCookie,
  verifyAdminFromRequest,
  verifyFirebaseIdTokenAsAdmin,
} from "@/lib/adminSession";
import { isFirebaseAdminConfigured } from "@/lib/firebaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    if (!isFirebaseAdminConfigured) {
      return NextResponse.json(
        {
          success: false,
          admin: null,
          error: "Firebase Admin credentials are not configured.",
        },
        { status: 503 },
      );
    }

    const admin = await verifyAdminFromRequest(request);
    return NextResponse.json({
      success: true,
      admin,
    });
  } catch {
    return NextResponse.json({ success: true, admin: null });
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!isFirebaseAdminConfigured) {
      return NextResponse.json(
        {
          success: false,
          error: "Firebase Admin credentials are not configured.",
        },
        { status: 503 },
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      idToken?: string;
    };
    const idToken = String(body.idToken ?? "").trim();

    if (!idToken) {
      return NextResponse.json(
        { success: false, error: "Firebase ID token is required." },
        { status: 400 },
      );
    }

    const admin = await verifyFirebaseIdTokenAsAdmin(idToken).catch(() => null);
    if (!admin) {
      return NextResponse.json(
        {
          success: false,
          error:
            "This account is not listed as an active admin in Firebase (admins collection).",
        },
        { status: 403 },
      );
    }

    const res = NextResponse.json({
      success: true,
      admin,
    });
    setAdminGateCookie(res);
    setAdminSessionCookie(res, admin);
    return res;
  } catch (error) {
    console.error("API /api/dashboard/auth POST error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to authenticate admin session." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const lockPortal = request.nextUrl.searchParams.get("lock") === "1";
  const res = NextResponse.json({ success: true, locked: lockPortal });
  clearAdminSessionCookie(res);
  if (lockPortal) {
    clearAdminGateCookie(res);
  }
  return res;
}
