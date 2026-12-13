import { NextRequest, NextResponse } from "next/server";

import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    if (!isFirebaseAdminConfigured) {
      return NextResponse.json({ success: true, reviews: [] });
    }

    const productId = request.nextUrl.searchParams.get("productId")?.trim();
    const db = getAdminDb();

    const snap = await db.collection("web_reviews").limit(100).get();
    const reviews = snap.docs
      .map((doc) => {
        const d = doc.data() as Record<string, unknown>;
        return {
          id: doc.id,
          productId: String(d.productId ?? ""),
          productName: String(d.productName ?? ""),
          userName: String(d.userName ?? "Customer"),
          rating: Number(d.rating ?? 5),
          title: String(d.title ?? ""),
          comment: String(d.comment ?? ""),
          status: String(d.status ?? "approved"),
          verifiedPurchase: Boolean(d.verifiedPurchase),
          createdAt: String(d.createdAt ?? ""),
        };
      })
      .filter((r) => r.status === "approved")
      .filter((r) => (!productId ? true : r.productId === productId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return NextResponse.json({ success: true, reviews });
  } catch (error) {
    console.error("API /api/reviews GET error:", error);
    return NextResponse.json({ success: false, reviews: [] }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      productId?: string | number;
      productName?: string;
      userName?: string;
      rating?: number;
      title?: string;
      comment?: string;
    };

    const productId = String(body.productId ?? "").trim();
    const userName = String(body.userName ?? "").trim();
    const rating = Math.min(5, Math.max(1, Math.round(Number(body.rating ?? 5))));
    const title = String(body.title ?? "").trim();
    const comment = String(body.comment ?? "").trim();

    if (!productId || !userName || !comment) {
      return NextResponse.json(
        { success: false, error: "Please enter your name and review comment." },
        { status: 400 },
      );
    }

    if (!isFirebaseAdminConfigured) {
      return NextResponse.json(
        { success: false, error: "Review storage is temporarily unavailable." },
        { status: 503 },
      );
    }

    const now = new Date().toISOString();
    const reviewDoc = {
      productId,
      productName: String(body.productName ?? "").trim(),
      userName,
      rating,
      title: title || null,
      comment,
      status: "approved",
      verifiedPurchase: false,
      createdAt: now,
    };

    const ref = await getAdminDb().collection("web_reviews").add(reviewDoc);

    return NextResponse.json({
      success: true,
      review: { id: ref.id, ...reviewDoc },
    });
  } catch (error) {
    console.error("API /api/reviews POST error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to submit review right now." },
      { status: 500 },
    );
  }
}
