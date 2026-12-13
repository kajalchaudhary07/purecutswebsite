import { NextRequest, NextResponse } from "next/server";

import {
  AdminNotConfiguredError,
  isFirebaseAdminConfigured,
} from "@/lib/firebaseAdmin";
import {
  OrderValidationError,
  createOrder,
} from "@/lib/ordersFirestore";
import {
  buildPayUFields,
  getPayUConfig,
  getSiteOrigin,
} from "@/lib/payu";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    if (!isFirebaseAdminConfigured) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Online payment is temporarily unavailable because Firebase Admin credentials are missing on the server.",
        },
        { status: 503 },
      );
    }

    const payuConfig = getPayUConfig();
    if (!payuConfig.configured) {
      return NextResponse.json(
        {
          success: false,
          error:
            "PayU is not configured. Please add PAYU_MERCHANT_KEY and PAYU_SALT on the server.",
        },
        { status: 503 },
      );
    }

    const body = await request.json();
    const paymentMethod = body?.paymentMethod === "CARD" ? "CARD" : "UPI";

    const forwarded = request.headers.get("x-forwarded-for");
    const customerIp =
      forwarded?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip")?.trim() ||
      "";
    const ua = request.headers.get("user-agent") || "";
    const detectedDevice = /mobile|android|iphone|ipod/i.test(ua)
      ? "Mobile"
      : /ipad|tablet/i.test(ua)
        ? "Tablet"
        : "Desktop";

    const order = await createOrder(body, {
      paymentMethod,
      payu: true,
      customerIp,
      deviceType: body?.deviceType || detectedDevice,
      origin: body?.origin || "Direct",
    });

    if (!order.payuTxnId) {
      return NextResponse.json(
        { success: false, error: "Unable to create a PayU transaction." },
        { status: 500 },
      );
    }

    const origin = getSiteOrigin(request);
    const callbackUrl = `${origin}/api/payments/payu/callback`;

    const fields = buildPayUFields({
      txnid: order.payuTxnId,
      orderNumber: order.orderNumber,
      amount: order.totalAmount,
      firstname: order.customerName.split(/\s+/)[0] || "Customer",
      email: order.customerEmail,
      phone: order.customerPhone,
      surl: callbackUrl,
      furl: callbackUrl,
    });

    return NextResponse.json({
      success: true,
      action: payuConfig.actionUrl,
      fields,
      orderNumber: order.orderNumber,
      amount: order.totalAmount,
    });
  } catch (error) {
    if (error instanceof OrderValidationError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 400 },
      );
    }

    if (error instanceof AdminNotConfiguredError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 503 },
      );
    }

    console.error("PayU initiate error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Unable to start the payment. Please try again.",
      },
      { status: 500 },
    );
  }
}
