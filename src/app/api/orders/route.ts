import { NextRequest, NextResponse } from "next/server";

import {
  AdminNotConfiguredError,
  getAdminAuth,
  isFirebaseAdminConfigured,
} from "@/lib/firebaseAdmin";
import { getWebSessionFromRequest } from "@/lib/webSession";
import { normalizePhone } from "@/lib/webUsers";
import {
  OrderValidationError,
  createOrder,
  getOrderByNumber,
  getOrderByTrackingId,
  getOrdersByPhone,
} from "@/lib/ordersFirestore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    if (!isFirebaseAdminConfigured) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Ordering is temporarily unavailable because Firebase Admin credentials are missing on the server.",
        },
        { status: 503 },
      );
    }

    const body = await request.json();

    if (body?.paymentMethod === "UPI" || body?.paymentMethod === "CARD") {
      return NextResponse.json(
        {
          success: false,
          error:
            "Online payments must be started through the PayU checkout flow.",
        },
        { status: 400 },
      );
    }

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
      paymentMethod: "COD",
      customerIp,
      deviceType: body?.deviceType || detectedDevice,
      origin: body?.origin || "Direct",
    });

    return NextResponse.json({
      success: true,
      order,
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

    console.error("API /api/orders POST error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Failed to save order. Please try again.",
      },
      { status: 500 },
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    if (!isFirebaseAdminConfigured) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Order lookup is temporarily unavailable because Firebase Admin credentials are missing on the server.",
          orders: [],
        },
        { status: 503 },
      );
    }

    const { searchParams } = new URL(request.url);
    const orderNumber = searchParams.get("orderNumber");
    const customerPhone = searchParams.get("customerPhone");
    const trackingId = searchParams.get("trackingId");

    if (orderNumber) {
      const order = await getOrderByNumber(orderNumber);

      if (!order) {
        return NextResponse.json(
          { error: "Order not found", success: false, orders: [] },
          { status: 404 },
        );
      }

      return NextResponse.json({
        ...order,
        success: true,
        order,
        orders: [order],
      });
    }

    if (trackingId) {
      const order = await getOrderByTrackingId(trackingId);
      return NextResponse.json({
        success: true,
        orders: order ? [order] : [],
        order,
      });
    }

    if (customerPhone) {
      // Listing orders for a phone number requires an authenticated session
      // matching that phone number (either website session cookie or Firebase ID token).
      const webSession = getWebSessionFromRequest(request);
      let sessionPhone = webSession ? normalizePhone(webSession.phone) : "";

      if (!sessionPhone) {
        const authHeader = request.headers.get("authorization") ?? "";
        const idToken = authHeader.toLowerCase().startsWith("bearer ")
          ? authHeader.slice(7).trim()
          : "";

        if (idToken) {
          try {
            const decoded = await getAdminAuth().verifyIdToken(idToken);
            sessionPhone = normalizePhone(decoded.phone_number);
          } catch {
            return NextResponse.json(
              {
                success: false,
                error: "Your session has expired. Please sign in again.",
                orders: [],
              },
              { status: 401 },
            );
          }
        }
      }

      if (!sessionPhone) {
        return NextResponse.json(
          {
            success: false,
            error: "Please sign in to view your orders.",
            orders: [],
          },
          { status: 401 },
        );
      }

      if (sessionPhone !== normalizePhone(customerPhone)) {
        return NextResponse.json(
          {
            success: false,
            error:
              "This mobile number is not linked to your signed-in account.",
            orders: [],
          },
          { status: 403 },
        );
      }

      const orders = await getOrdersByPhone(customerPhone);
      return NextResponse.json({
        success: true,
        orders,
      });
    }

    return NextResponse.json(
      {
        success: false,
        error:
          "Provide an orderNumber, trackingId, or customerPhone to look up orders.",
        orders: [],
      },
      { status: 400 },
    );
  } catch (error) {
    if (error instanceof AdminNotConfiguredError) {
      return NextResponse.json(
        { success: false, error: error.message, orders: [] },
        { status: 503 },
      );
    }

    console.error("API /api/orders GET error:", error);

    return NextResponse.json(
      { error: "Failed to fetch orders", success: false, orders: [] },
      { status: 500 },
    );
  }
}
