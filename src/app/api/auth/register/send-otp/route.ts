import { NextRequest, NextResponse } from "next/server";

import {
  AdminNotConfiguredError,
  isFirebaseAdminConfigured,
} from "@/lib/firebaseAdmin";
import { WebAuthError, startWebEmailSignupOtp } from "@/lib/webUsers";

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

    const result = await startWebEmailSignupOtp({
      name: String(body?.name ?? ""),
      phone: String(body?.phone ?? ""),
      email: String(body?.email ?? ""),
      password: String(body?.password ?? ""),
    });

    const isDevFallback = result.deliveryMode === "dev_fallback";

    return NextResponse.json({
      success: true,
      email: result.email,
      deliveryMode: result.deliveryMode,
      ...(isDevFallback && result.devOtp ? { devOtp: result.devOtp } : {}),
      message: isDevFallback
        ? `Test OTP generated for ${result.email} (Email SMTP not configured yet).`
        : `Verification OTP sent to ${result.email}. Please check your inbox (and spam folder).`,
    });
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

    console.error("API /api/auth/register/send-otp error:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Unable to send verification OTP right now. Please try again.",
      },
      { status: 500 },
    );
  }
}
