import { NextRequest, NextResponse } from "next/server";

import { verifyAdminFromRequest } from "@/lib/adminSession";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toIsoString(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    value &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof (value as { toDate: () => Date }).toDate === "function"
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return "";
}

export async function GET(request: NextRequest) {
  try {
    if (!isFirebaseAdminConfigured) {
      return NextResponse.json(
        {
          success: false,
          error: "Firebase Admin credentials are not configured.",
        },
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

    const db = getAdminDb();

    const [ordersSnap, usersSnap, verificationsSnap, trackingSnap] =
      await Promise.all([
        db.collection("web_orders").limit(200).get(),
        db.collection("web_users").limit(200).get(),
        db.collection("web_verification_requests").limit(200).get(),
        db.collection("web_tracking").limit(150).get(),
      ]);

    const rawOrders = ordersSnap.docs
      .map((doc) => {
        const d = doc.data() as Record<string, unknown>;
        const customerName = String(d.customerName ?? "");
        const customerEmail = String(d.customerEmail ?? "");
        const customerPhone = String(d.customerPhone ?? "");
        const salonName = d.salonName ? String(d.salonName) : null;
        const addressLine = String(d.addressLine ?? "");
        const city = String(d.city ?? "");
        const state = String(d.state ?? "");
        const pincode = String(d.pincode ?? "");

        const billingRaw = (d.billing as Record<string, unknown>) ?? {};
        const shippingRaw = (d.shipping as Record<string, unknown>) ?? {};

        const billing = {
          name: String(billingRaw.name ?? customerName),
          salonName:
            billingRaw.salonName !== undefined
              ? billingRaw.salonName
                ? String(billingRaw.salonName)
                : null
              : salonName,
          addressLine: String(billingRaw.addressLine ?? addressLine),
          city: String(billingRaw.city ?? city),
          state: String(billingRaw.state ?? state),
          pincode: String(billingRaw.pincode ?? pincode),
          email: String(billingRaw.email ?? customerEmail),
          phone: String(billingRaw.phone ?? customerPhone),
        };

        const shipping = {
          name: String(shippingRaw.name ?? customerName),
          salonName:
            shippingRaw.salonName !== undefined
              ? shippingRaw.salonName
                ? String(shippingRaw.salonName)
                : null
              : salonName,
          addressLine: String(shippingRaw.addressLine ?? addressLine),
          city: String(shippingRaw.city ?? city),
          state: String(shippingRaw.state ?? state),
          pincode: String(shippingRaw.pincode ?? pincode),
          phone: String(shippingRaw.phone ?? customerPhone),
        };

        const orderNumber = String(d.orderNumber ?? doc.id);
        const subtotal = Number(d.subtotal ?? d.totalAmount ?? 0);
        const discount = Number(d.discount ?? 0);
        const deliveryFee = Number(d.deliveryFee ?? 0);
        const totalAmount = Number(d.totalAmount ?? 0);

        return {
          id: doc.id,
          orderNumber,
          invoiceNumber: String(d.invoiceNumber ?? `INV-${orderNumber}`),
          invoiceNotes: String(d.invoiceNotes ?? ""),
          customerName,
          customerEmail,
          customerPhone,
          customerIp: String(d.customerIp ?? ""),
          deviceType: String(d.deviceType ?? "Web"),
          origin: String(d.origin ?? "Direct"),
          customerType: String(d.customerType ?? "LOCAL_CUSTOMER"),
          salonName,
          gstNumber: d.gstNumber ? String(d.gstNumber) : null,
          udyamNumber: d.udyamNumber ? String(d.udyamNumber) : null,
          addressLine,
          city,
          state,
          pincode,
          billing,
          shipping,
          subtotal,
          discount,
          couponCode: d.couponCode ? String(d.couponCode) : null,
          deliveryFee,
          totalAmount,
          paymentMethod: String(d.paymentMethod ?? "COD"),
          paymentStatus: String(d.paymentStatus ?? "PENDING"),
          orderStatus: String(d.orderStatus ?? "CONFIRMED"),
          payuTxnId: d.payuTxnId ? String(d.payuTxnId) : null,
          payuMihpayId: d.payuMihpayId ? String(d.payuMihpayId) : null,
          trackingId: String(d.trackingId ?? ""),
          courierPartner: String(d.courierPartner ?? ""),
          items: Array.isArray(d.items) ? d.items : [],
          orderNotes: Array.isArray(d.orderNotes) ? d.orderNotes : [],
          createdAt: toIsoString(d.createdAt),
          updatedAt: toIsoString(d.updatedAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    // Precompute Customer History per phone number
    const historyByPhone: Record<
      string,
      { totalOrders: number; totalRevenue: number; averageOrderValue: number }
    > = {};
    for (const o of rawOrders) {
      const key = o.customerPhone || o.customerEmail;
      if (!key) continue;
      if (!historyByPhone[key]) {
        historyByPhone[key] = {
          totalOrders: 0,
          totalRevenue: 0,
          averageOrderValue: 0,
        };
      }
      historyByPhone[key].totalOrders += 1;
      if (o.orderStatus !== "CANCELLED" && o.paymentStatus !== "FAILED") {
        historyByPhone[key].totalRevenue += o.totalAmount;
      }
    }
    for (const key of Object.keys(historyByPhone)) {
      const h = historyByPhone[key];
      h.averageOrderValue =
        h.totalOrders > 0 ? Math.round(h.totalRevenue / h.totalOrders) : 0;
    }

    const orders = rawOrders.map((o) => {
      const key = o.customerPhone || o.customerEmail;
      return {
        ...o,
        customerHistory: historyByPhone[key] ?? {
          totalOrders: 1,
          totalRevenue: o.totalAmount,
          averageOrderValue: o.totalAmount,
        },
      };
    });

    const users = usersSnap.docs
      .map((doc) => {
        const d = doc.data() as Record<string, unknown>;
        const details = (d.salonDetails as Record<string, unknown>) ?? {};
        return {
          uid: doc.id,
          name: String(d.name ?? ""),
          email: String(d.email ?? ""),
          phone: String(d.phone ?? ""),
          accountType: String(d.accountType ?? "local_customer"),
          emailVerified: Boolean(d.emailVerified),
          salonName: String(details.salonName ?? d.salonName ?? ""),
          gstin: String(details.gstin ?? d.gstin ?? ""),
          udyamNumber: String(details.udyamNumber ?? d.udyamNumber ?? ""),
          isVerified: Boolean(details.isVerified),
          city: String(details.city ?? d.city ?? ""),
          pincode: String(details.pincode ?? d.pincode ?? ""),
          createdAt: toIsoString(d.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const verifications = verificationsSnap.docs
      .map((doc) => {
        const d = doc.data() as Record<string, unknown>;
        return {
          id: doc.id,
          type: String(d.type ?? "GSTIN"),
          gstNumber: d.gstNumber ? String(d.gstNumber) : null,
          udyamNumber: d.udyamNumber ? String(d.udyamNumber) : null,
          salonName: d.salonName ? String(d.salonName) : null,
          phone: d.phone ? String(d.phone) : null,
          userId: d.userId ? String(d.userId) : null,
          verificationStatus: String(d.verificationStatus ?? "rule_verified"),
          gstState: d.gstState ? String(d.gstState) : null,
          gstEntityType: d.gstEntityType ? String(d.gstEntityType) : null,
          udyamState: d.udyamState ? String(d.udyamState) : null,
          reviewedBy: d.reviewedBy ? String(d.reviewedBy) : null,
          reviewedAt: toIsoString(d.reviewedAt),
          accountMatched: typeof d.accountMatched === "boolean" ? d.accountMatched : null,
          source: String(d.source ?? "checkout"),
          createdAt: toIsoString(d.createdAt),
          updatedAt: toIsoString(d.updatedAt),
        };
      })
      .sort((a, b) =>
        (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt),
      );

    const trackingLogs = trackingSnap.docs
      .map((doc) => {
        const d = doc.data() as Record<string, unknown>;
        return {
          id: doc.id,
          eventType: String(d.eventType ?? ""),
          email: d.email ? String(d.email) : null,
          phone: d.phone ? String(d.phone) : null,
          orderNumber: d.orderNumber ? String(d.orderNumber) : null,
          metadata: (d.metadata as Record<string, unknown>) ?? {},
          createdAt: toIsoString(d.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const confirmedOrPaidOrders = orders.filter(
      (o) => o.orderStatus !== "CANCELLED" && o.paymentStatus !== "FAILED",
    );
    const totalRevenue = confirmedOrPaidOrders.reduce(
      (sum, o) => sum + (Number.isFinite(o.totalAmount) ? o.totalAmount : 0),
      0,
    );
    const paidRevenue = orders
      .filter((o) => o.paymentStatus === "PAID")
      .reduce(
        (sum, o) => sum + (Number.isFinite(o.totalAmount) ? o.totalAmount : 0),
        0,
      );
    const codOrders = orders.filter((o) => o.paymentMethod === "COD").length;
    const pendingVerifications = verifications.filter(
      (v) =>
        v.verificationStatus !== "admin_verified" &&
        v.verificationStatus !== "rejected",
    ).length;

    return NextResponse.json({
      success: true,
      admin,
      stats: {
        totalOrders: orders.length,
        totalRevenue,
        paidRevenue,
        codOrders,
        totalUsers: users.length,
        totalVerifications: verifications.length,
        pendingVerifications,
        kycRecommendationThreshold: 100,
      },
      orders,
      users,
      verifications,
      trackingLogs,
    });
  } catch (error) {
    console.error("API /api/dashboard/overview error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load dashboard data." },
      { status: 500 },
    );
  }
}
