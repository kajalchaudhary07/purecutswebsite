import { NextRequest, NextResponse } from "next/server";

import {
  AdminNotConfiguredError,
  isFirebaseAdminConfigured,
} from "@/lib/firebaseAdmin";
import {
  getOrCreateUserFromToken,
  verifyFirebaseIdToken,
} from "@/lib/firebaseUsers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    if (!isFirebaseAdminConfigured) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Login is temporarily unavailable because Firebase Admin credentials are missing on the server.",
        },
        { status: 503 },
      );
    }

    let body: Record<string, unknown> = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    const idToken =
      typeof body.idToken === "string" ? body.idToken.trim() : "";
    const pincode = String(body.pincode ?? "")
      .replace(/\D/g, "")
      .slice(0, 6);

    if (!idToken) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Please verify the SMS OTP before signing in.",
        },
        { status: 401 },
      );
    }

    let decoded;
    try {
      decoded = await verifyFirebaseIdToken(idToken);
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: "Your OTP session has expired. Please request a new OTP.",
        },
        { status: 401 },
      );
    }

    const user = await getOrCreateUserFromToken(decoded, { pincode });

    return NextResponse.json({
      success: true,
      message: "Login successful",
      user,
    });
  } catch (error) {
    if (error instanceof AdminNotConfiguredError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 503 },
      );
    }

    console.error("OTP login error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Unable to complete login. Please try again.",
      },
      { status: 500 },
    );
  }
}
