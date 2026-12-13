import { NextRequest, NextResponse } from "next/server";

import {
  AdminNotConfiguredError,
  isFirebaseAdminConfigured,
} from "@/lib/firebaseAdmin";
import { setWebSessionCookie } from "@/lib/webSession";
import { WebAuthError, verifyWebEmailSignupOtp } from "@/lib/webUsers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    if (!isFirebaseAdminConfigured) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Sign up is temporarily unavailable because Firebase Admin credentials are missing on the server.",
        },
        { status: 503 },
      );
    }

    const body = await request.json();

    const user = await verifyWebEmailSignupOtp({
      email: String(body?.email ?? ""),
      otp: String(body?.otp ?? ""),
      pincode: String(body?.pincode ?? ""),
    });

    const response = NextResponse.json(
      {
        success: true,
        message: "Email verified and account created successfully!",
        user,
      },
      { status: 201 },
    );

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

    console.error("API /api/auth/register/verify-otp error:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Unable to verify OTP right now. Please try again.",
      },
      { status: 500 },
    );
  }
}
