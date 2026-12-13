import { NextRequest, NextResponse } from "next/server";

import { validateGstinMath } from "@/lib/businessVerification";
import { isFirebaseAdminConfigured } from "@/lib/firebaseAdmin";
import { getWebSessionFromRequest } from "@/lib/webSession";
import { updateWebUserProfile } from "@/lib/webUsers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    if (!isFirebaseAdminConfigured) {
      return NextResponse.json(
        {
          success: false,
          error: "Profile service is unavailable because Firebase Admin is not configured.",
        },
        { status: 503 },
      );
    }

    const session = getWebSessionFromRequest(request);
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Please sign in to save your profile." },
        { status: 401 },
      );
    }

    const body = await request.json();
    const gstCandidate = String(body?.salonDetails?.gstin ?? body?.gstin ?? "").trim();
    if (gstCandidate) {
      const gstCheck = validateGstinMath(gstCandidate);
      if (!gstCheck.valid) {
        return NextResponse.json(
          { success: false, error: gstCheck.error || "Invalid GSTIN number." },
          { status: 400 },
        );
      }
    }

    const updatedUser = await updateWebUserProfile(session.uid, body ?? {});

    if (!updatedUser) {
      return NextResponse.json(
        { success: false, error: "Account not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      user: updatedUser,
    });
  } catch (error) {
    console.error("API /api/account/profile error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to save profile." },
      { status: 500 },
    );
  }
}
