import { NextRequest, NextResponse } from "next/server";

import { verifyAdminFromRequest } from "@/lib/adminSession";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebaseAdmin";
import { normalizePhone, recordWebTrackingEvent } from "@/lib/webUsers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest) {
  try {
    if (!isFirebaseAdminConfigured) {
      return NextResponse.json(
        { success: false, error: "Firebase Admin is not configured." },
        { status: 503 },
      );
    }

    const admin = await verifyAdminFromRequest(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Admin authentication required." },
        { status: 401 },
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      docId?: string;
      action?: "approve" | "reject";
    };

    const docId = String(body.docId ?? "").trim();
    const action = body.action === "reject" ? "reject" : "approve";

    if (!docId) {
      return NextResponse.json(
        { success: false, error: "Verification document ID is required." },
        { status: 400 },
      );
    }

    const db = getAdminDb();
    const docRef = db.collection("web_verification_requests").doc(docId);
    const snap = await docRef.get();
    if (!snap.exists) {
      return NextResponse.json(
        { success: false, error: "Verification request not found." },
        { status: 404 },
      );
    }

    const data = snap.data() as Record<string, unknown>;
    const now = new Date().toISOString();
    const nextStatus = action === "approve" ? "admin_verified" : "rejected";

    await docRef.set(
      {
        verificationStatus: nextStatus,
        reviewedBy: admin.email || admin.name,
        reviewedAt: now,
        updatedAt: now,
      },
      { merge: true },
    );

    // Sync approval status to matching web_users account if found
    let targetUserId = data.userId ? String(data.userId) : "";
    const phone = normalizePhone(data.phone);

    if (targetUserId && !(await db.collection("web_users").doc(targetUserId).get()).exists) {
      targetUserId = "";
    }

    if (!targetUserId && phone.length === 10) {
      const userSnap = await db
        .collection("web_users")
        .where("phone", "==", phone)
        .limit(1)
        .get();
      if (!userSnap.empty) {
        targetUserId = userSnap.docs[0].id;
      }
    }

    if (targetUserId) {
      const userPatch: Record<string, unknown> = {
        updatedAt: now,
      };
      if (action === "approve") {
        userPatch.accountType = "salon_owner";
        userPatch.salonDetails = {
          salonName: data.salonName ? String(data.salonName) : "",
          gstin: data.gstNumber ? String(data.gstNumber) : "",
          udyamNumber: data.udyamNumber ? String(data.udyamNumber) : "",
          isVerified: true,
        };
      } else {
        userPatch.salonDetails = { isVerified: false };
      }
      await db
        .collection("web_users")
        .doc(targetUserId)
        .set(userPatch, { merge: true });
    }

    await docRef.set({ accountMatched: Boolean(targetUserId) }, { merge: true });

    await recordWebTrackingEvent({
      eventType: "profile_updated",
      userId: targetUserId || null,
      phone: phone || null,
      metadata: {
        action: `admin_verification_${action}`,
        docId,
        reviewedBy: admin.email || admin.name,
      },
    });

    return NextResponse.json({
      success: true,
      docId,
      verificationStatus: nextStatus,
      reviewedBy: admin.email || admin.name,
      reviewedAt: now,
      accountMatched: Boolean(targetUserId),
    });
  } catch (error) {
    console.error("API /api/dashboard/verifications PATCH error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update verification status." },
      { status: 500 },
    );
  }
}
