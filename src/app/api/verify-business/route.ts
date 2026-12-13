import { NextRequest, NextResponse } from "next/server";

import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebaseAdmin";
import {
  validateGstinMath,
  validateUdyamRules,
  type GstinValidationResult,
  type UdyamValidationResult,
} from "@/lib/businessVerification";
import { getWebSessionFromRequest } from "@/lib/webSession";
import { normalizePhone, recordWebTrackingEvent } from "@/lib/webUsers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WEB_VERIFICATION_COLLECTION = "web_verification_requests";

async function lookupVerifiedSalonInFirebase(
  gstin?: string,
  udyamNumber?: string,
): Promise<{ matched: boolean; salonName: string | null }> {
  if (!isFirebaseAdminConfigured) {
    return { matched: false, salonName: null };
  }

  const db = getAdminDb();

  if (gstin) {
    const webSnap = await db
      .collection("web_users")
      .where("salonDetails.gstin", "==", gstin)
      .limit(1)
      .get();
    if (!webSnap.empty) {
      const data = webSnap.docs[0].data() as Record<string, unknown>;
      const details = (data.salonDetails as Record<string, unknown>) ?? {};
      if (details.isVerified === true) {
        return {
          matched: true,
          salonName: details.salonName ? String(details.salonName) : null,
        };
      }
    }

    const salonSnap = await db
      .collection("salons")
      .where("gstNumber", "==", gstin)
      .limit(1)
      .get();
    if (!salonSnap.empty) {
      const data = salonSnap.docs[0].data() as Record<string, unknown>;
      return {
        matched: true,
        salonName: data.salonName
          ? String(data.salonName)
          : data.name
            ? String(data.name)
            : null,
      };
    }
  }

  if (udyamNumber) {
    const webSnap = await db
      .collection("web_users")
      .where("salonDetails.udyamNumber", "==", udyamNumber)
      .limit(1)
      .get();
    if (!webSnap.empty) {
      const data = webSnap.docs[0].data() as Record<string, unknown>;
      const details = (data.salonDetails as Record<string, unknown>) ?? {};
      if (details.isVerified === true) {
        return {
          matched: true,
          salonName: details.salonName ? String(details.salonName) : null,
        };
      }
    }

    const salonSnap = await db
      .collection("salons")
      .where("udyamNumber", "==", udyamNumber)
      .limit(1)
      .get();
    if (!salonSnap.empty) {
      const data = salonSnap.docs[0].data() as Record<string, unknown>;
      return {
        matched: true,
        salonName: data.salonName
          ? String(data.salonName)
          : data.name
            ? String(data.name)
            : null,
      };
    }
  }

  return { matched: false, salonName: null };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      gstNumber?: string;
      udyamNumber?: string;
      salonName?: string;
      phone?: string;
      source?: string;
    };

    const rawGst = String(body.gstNumber ?? "").trim();
    const rawUdyam = String(body.udyamNumber ?? "").trim();

    if (!rawGst && !rawUdyam) {
      return NextResponse.json(
        {
          success: false,
          error: "Please enter a GSTIN or UDYAM number to verify.",
        },
        { status: 400 },
      );
    }

    let gstResult: GstinValidationResult | null = null;
    let udyamResult: UdyamValidationResult | null = null;
    const fieldErrors: Record<string, string> = {};

    if (rawGst) {
      gstResult = validateGstinMath(rawGst);
      if (!gstResult.valid) {
        fieldErrors.gstNumber = gstResult.error || "Invalid GSTIN.";
      }
    }

    if (rawUdyam) {
      udyamResult = validateUdyamRules(rawUdyam);
      if (!udyamResult.valid) {
        fieldErrors.udyamNumber = udyamResult.error || "Invalid UDYAM number.";
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      const firstError = Object.values(fieldErrors)[0];
      return NextResponse.json(
        {
          success: false,
          error: firstError,
          fieldErrors,
          gst: gstResult,
          udyam: udyamResult,
        },
        { status: 400 },
      );
    }

    const cleanGst = gstResult?.normalized || "";
    const cleanUdyam = udyamResult?.normalized || "";

    // Check if already verified in Firebase (web_users / salons)
    const firebaseMatch = await lookupVerifiedSalonInFirebase(
      cleanGst || undefined,
      cleanUdyam || undefined,
    ).catch(() => ({ matched: false, salonName: null }));

    const verificationStatus = firebaseMatch.matched
      ? "firebase_verified"
      : "rule_verified";

    // Optional live KYC API hook (Cashfree / Sandbox / Surepass) can be plugged here later
    // once KYC_API_KEY is configured in environment variables.

    const session = getWebSessionFromRequest(request);
    const phone = normalizePhone(body.phone || session?.phone);

    if (isFirebaseAdminConfigured) {
      try {
        const db = getAdminDb();
        const now = new Date().toISOString();
        const docId = cleanGst || cleanUdyam;
        await db
          .collection(WEB_VERIFICATION_COLLECTION)
          .doc(docId)
          .set(
            {
              channel: "website",
              type: cleanGst && cleanUdyam ? "BOTH" : cleanGst ? "GSTIN" : "UDYAM",
              gstNumber: cleanGst || null,
              udyamNumber: cleanUdyam || null,
              salonName:
                String(body.salonName ?? "").trim() ||
                firebaseMatch.salonName ||
                null,
              phone: phone || null,
              userId: session?.uid || null,
              verificationStatus,
              gstState: gstResult?.stateName || null,
              gstEntityType: gstResult?.entityType || null,
              udyamState: udyamResult?.stateName || null,
              source: String(body.source ?? "checkout"),
              updatedAt: now,
              createdAt: now,
            },
            { merge: true },
          );

        await recordWebTrackingEvent({
          eventType: "profile_updated",
          userId: session?.uid || null,
          email: session?.email || null,
          phone: phone || null,
          metadata: {
            action: "business_verification",
            verificationStatus,
            hasGst: Boolean(cleanGst),
            hasUdyam: Boolean(cleanUdyam),
          },
        });
      } catch (err) {
        console.warn("[verify-business] Unable to log verification request:", err);
      }
    }

    const parts: string[] = [];
    if (gstResult?.valid) {
      parts.push(
        `GSTIN verified (${gstResult.stateName} · ${gstResult.entityType})`,
      );
    }
    if (udyamResult?.valid) {
      parts.push(`UDYAM validated (${udyamResult.stateName})`);
    }

    return NextResponse.json({
      success: true,
      verificationStatus,
      matchedSalonName: firebaseMatch.salonName,
      gst: gstResult,
      udyam: udyamResult,
      message: parts.join(" & "),
    });
  } catch (error) {
    console.error("API /api/verify-business error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to verify business details right now." },
      { status: 500 },
    );
  }
}
