import { NextRequest, NextResponse } from "next/server";

import {
  AdminNotConfiguredError,
  isFirebaseAdminConfigured,
} from "@/lib/firebaseAdmin";
import { setWebSessionCookie } from "@/lib/webSession";
import { WebAuthError, authenticateWebUser } from "@/lib/webUsers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    if (!isFirebaseAdminConfigured) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Sign in is temporarily unavailable because Firebase Admin credentials are missing on the server.",
        },
        { status: 503 },
      );
    }

    const body = await request.json();
    const user = await authenticateWebUser({
      email: String(body?.email ?? ""),
      password: String(body?.password ?? ""),
    });

    const response = NextResponse.json({
      success: true,
      message: "Signed in successfully!",
      user,
    });

    setWebSessionCookie(response, {
      uid: user.uid,
      email: user.email,
      phone: user.phone,
    });

    return response;
  } catch (error) {
    if (error instanceof WebAuthError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.status },
      );
    }

    if (error instanceof AdminNotConfiguredError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 503 },
      );
    }

    console.error("API /api/auth/login error:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Unable to sign in right now. Please try again.",
      },
      { status: 500 },
    );
  }
}
