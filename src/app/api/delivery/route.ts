import { NextRequest, NextResponse } from "next/server";
import { verifyAdminFromRequest } from "@/lib/adminSession";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { getDeliveryRates } from "@/lib/deliverySettings";

export const dynamic = "force-dynamic";

export async function GET() {
  try { return NextResponse.json({ success: true, rates: await getDeliveryRates() }); }
  catch { return NextResponse.json({ success: false, error: "Delivery rates are unavailable." }, { status: 503 }); }
}

export async function PUT(request: NextRequest) {
  try {
    if (!await verifyAdminFromRequest(request)) return NextResponse.json({ success: false, error: "Admin authentication required." }, { status: 401 });
    const body = await request.json();
    const keys = ["wagholi", "pune", "outsidePune"] as const;
    if (keys.some((key) => typeof body[key] !== "number" || !Number.isFinite(body[key]) || body[key] < 0 || body[key] > 100000)) {
      return NextResponse.json({ success: false, error: "Enter valid non-negative delivery rates." }, { status: 400 });
    }
    const rates = { wagholi: body.wagholi, pune: body.pune, outsidePune: body.outsidePune };
    await getAdminDb().collection("settings").doc("delivery").set(rates, { merge: true });
    return NextResponse.json({ success: true, rates });
  } catch { return NextResponse.json({ success: false, error: "Unable to save delivery rates." }, { status: 500 }); }
}
