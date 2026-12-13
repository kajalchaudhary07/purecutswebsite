import { NextRequest, NextResponse } from "next/server";

import { isFirebaseAdminConfigured } from "@/lib/firebaseAdmin";
import {
  getOrderByPayuTxnId,
  updateOrderPayment,
} from "@/lib/ordersFirestore";
import {
  getPayUConfig,
  getSiteOrigin,
  verifyPayUReverseHash,
} from "@/lib/payu";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PayUPayload = Record<string, string>;

async function readPayload(request: NextRequest): Promise<PayUPayload> {
  const payload: PayUPayload = {};

  if (request.method === "POST") {
    try {
      const form = await request.formData();
      form.forEach((value, key) => {
        payload[key] = typeof value === "string" ? value : "";
      });
    } catch {
      return payload;
    }
    return payload;
  }

  request.nextUrl.searchParams.forEach((value, key) => {
    payload[key] = value;
  });
  return payload;
}

async function handleCallback(request: NextRequest) {
  const origin = getSiteOrigin(request);
  const redirect = (orderNumber: string, payment: string) => {
    const params = new URLSearchParams();
    if (orderNumber) params.set("orderNumber", orderNumber);
    params.set("payment", payment);
    return NextResponse.redirect(
      `${origin}/order-success?${params.toString()}`,
      303,
    );
  };

  const payload = await readPayload(request);
  const txnid = String(payload.txnid ?? "").trim();
  const orderNumberHint = String(payload.udf1 ?? "").trim();

  if (!txnid) {
    return redirect(orderNumberHint, "failed");
  }

  if (!isFirebaseAdminConfigured) {
    return redirect(orderNumberHint, "failed");
  }

  const order = await getOrderByPayuTxnId(txnid);
  if (!order) {
    return redirect(orderNumberHint, "failed");
  }

  // PayU can call back more than once (success URL + failure URL + retries).
  // Never downgrade an order that has already been paid.
  if (order.paymentStatus === "PAID") {
    return redirect(order.orderNumber, "success");
  }

  const config = getPayUConfig();
  const hashVerified =
    config.configured && verifyPayUReverseHash(payload);

  if (!hashVerified) {
    // Untrusted payload: do not modify the order. PayU itself is the only
    // party that can produce a valid hash with the server-side salt.
    console.warn("[payu] Reverse hash verification failed.", {
      txnid,
      status: payload.status,
    });
    return redirect(order.orderNumber, "failed");
  }

  const status = String(payload.status ?? "").toLowerCase();
  const paymentStatus =
    status === "success"
      ? "PAID"
      : status === "pending"
        ? "PENDING"
        : "FAILED";
  const paymentParam =
    paymentStatus === "PAID"
      ? "success"
      : paymentStatus === "PENDING"
        ? "pending"
        : "failed";

  await updateOrderPayment(order.orderNumber, {
    paymentStatus,
    paymentGateway: "PAYU",
    payuTxnId: txnid,
    payuMihpayId: String(payload.mihpayid ?? ""),
    payuStatus: status,
    payuMode: String(payload.mode ?? ""),
    payuBankRef: String(payload.bank_ref_num ?? ""),
    payuError: String(payload.error_Message ?? payload.error ?? ""),
    payuResponse: JSON.stringify(payload),
    paidAt: paymentStatus === "PAID" ? new Date().toISOString() : null,
    orderStatus:
      paymentStatus === "PAID" ? "CONFIRMED" : order.orderStatus,
  });

  return redirect(order.orderNumber, paymentParam);
}

export async function POST(request: NextRequest) {
  return handleCallback(request);
}

export async function GET(request: NextRequest) {
  return handleCallback(request);
}
