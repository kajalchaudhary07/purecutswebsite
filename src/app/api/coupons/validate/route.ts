import { NextRequest, NextResponse } from "next/server";

import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebaseAdmin";
import { validateCoupon } from "@/lib/products";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      code?: string;
      subtotal?: number;
    };
    const rawCode = String(body.code ?? "").trim().toUpperCase();
    const subtotal = Number(body.subtotal) || 0;

    if (!rawCode) {
      return NextResponse.json(
        { valid: false, message: "Coupon code is required" },
        { status: 400 },
      );
    }

    // Check Firebase web_coupons first so coupons created/paused in /dashboard take priority
    if (isFirebaseAdminConfigured) {
      try {
        const snap = await getAdminDb()
          .collection("web_coupons")
          .doc(rawCode)
          .get();

        if (snap.exists) {
          const c = snap.data() as Record<string, unknown>;
          if (c.isActive === false || c.deleted === true) {
            return NextResponse.json({
              valid: false,
              discount: 0,
              message: `Coupon ${rawCode} is currently paused.`,
            });
          }

          const minOrderValue = Number(c.minOrderValue ?? 0);
          if (subtotal < minOrderValue) {
            return NextResponse.json({
              valid: false,
              discount: 0,
              message: `Minimum order value for ${rawCode} is ₹${minOrderValue}`,
            });
          }

          const discountType =
            c.discountType === "flat" ? "flat" : "percentage";
          const discountValue = Number(c.discountValue ?? 0);
          const maxDiscount = Number(c.maxDiscount ?? 0) || discountValue;

          const discount =
            discountType === "percentage"
              ? Math.min(
                  Math.round((subtotal * discountValue) / 100),
                  maxDiscount > 0 ? maxDiscount : subtotal,
                )
              : Math.min(discountValue, subtotal);

          return NextResponse.json({
            valid: true,
            discount,
            message: `Coupon ${rawCode} applied! You saved ₹${discount}`,
            coupon: {
              id: rawCode,
              code: rawCode,
              discountType,
              discountValue,
              minOrderValue,
              maxDiscount,
            },
          });
        }
      } catch (err) {
        console.warn("[coupons/validate] Firestore lookup failed:", err);
        return NextResponse.json({ valid: false, message: "Coupon validation is temporarily unavailable. Please try again." }, { status: 503 });
      }
    }

    const result = await validateCoupon(rawCode, subtotal);
    return NextResponse.json(result);
  } catch (error) {
    console.error("API /api/coupons/validate error:", error);
    return NextResponse.json(
      { valid: false, message: "Error validating coupon" },
      { status: 500 },
    );
  }
}
