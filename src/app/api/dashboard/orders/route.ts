import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";

import { verifyAdminFromRequest } from "@/lib/adminSession";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebaseAdmin";
import { recordWebTrackingEvent } from "@/lib/webUsers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ORDER_STATUSES = new Set([
  "PAYMENT_PENDING",
  "CONFIRMED",
  "PACKED",
  "IN_TRANSIT",
  "DELIVERED",
  "CANCELLED",
  "REFUNDED",
]);

const ALLOWED_PAYMENT_STATUSES = new Set([
  "PENDING",
  "PAID",
  "FAILED",
  "REFUNDED",
]);

async function sendOrderEmail(input: {
  to: string;
  customerName: string;
  orderNumber: string;
  invoiceNumber: string;
  orderStatus: string;
  totalAmount: number;
  courierPartner?: string;
  trackingId?: string;
  items: Array<{ name?: string; quantity?: number; price?: number }>;
}) {
  const smtpUser = (process.env.SMTP_USER || "").trim();
  const smtpPass = (process.env.SMTP_PASS || "").trim();
  const smtpHost = (process.env.SMTP_HOST || "smtp.gmail.com").trim();
  const smtpPort = Number(process.env.SMTP_PORT || "465");
  const fromAddress = (
    process.env.SMTP_FROM ||
    (smtpUser ? `PureCuts <${smtpUser}>` : "PureCuts <no-reply@purecuts.in>")
  ).trim();

  if (!smtpUser || !smtpPass) {
    throw new Error("SMTP email credentials are not configured.");
  }

  const itemsRows = input.items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0;border-bottom:1px solid #eee;">${i.name || "Item"} × ${i.quantity || 1}</td><td style="padding:6px 0;border-bottom:1px solid #eee;text-align:right;">₹${((i.price || 0) * (i.quantity || 1)).toLocaleString("en-IN")}</td></tr>`,
    )
    .join("");

  const trackingHtml = input.trackingId
    ? `<p style="margin:12px 0;padding:10px 14px;background:#f3f0fc;border-radius:8px;color:#3b2676;"><strong>Courier Tracking:</strong> ${input.courierPartner ? `${input.courierPartner} · ` : ""}${input.trackingId}</p>`
    : "";

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    auth: { user: smtpUser, pass: smtpPass },
  });

  await transporter.sendMail({
    from: fromAddress,
    to: input.to,
    subject: `PureCuts Order #${input.orderNumber} Update (${input.orderStatus.replace(/_/g, " ")})`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8f7fc;">
        <div style="background:#ffffff;border-radius:14px;padding:24px;border:1px solid #e9e4f7;">
          <h2 style="margin:0 0 8px;color:#795BCB;">PureCuts Order #${input.orderNumber}</h2>
          <p style="color:#475569;font-size:14px;">Hi ${input.customerName || "Customer"},</p>
          <p style="color:#475569;font-size:14px;">
            Invoice: <strong>${input.invoiceNumber}</strong> • Status: <strong>${input.orderStatus.replace(/_/g, " ")}</strong>
          </p>
          ${trackingHtml}
          <table style="width:100%;font-size:13px;border-collapse:collapse;margin:14px 0;">
            ${itemsRows}
          </table>
          <p style="text-align:right;font-size:16px;font-weight:700;color:#0f172a;">
            Order Total: ₹${Number(input.totalAmount || 0).toLocaleString("en-IN")}
          </p>
        </div>
      </div>
    `,
  });
}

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
      orderNumber?: string;
      orderStatus?: string;
      paymentStatus?: string;
      trackingId?: string;
      courierPartner?: string;
      invoiceNumber?: string;
      invoiceNotes?: string;
      billing?: Record<string, unknown>;
      shipping?: Record<string, unknown>;
      newNote?: { note?: string; type?: "private" | "customer" };
      action?: "send_email";
    };

    const orderNumber = String(body.orderNumber ?? "").trim();
    if (!orderNumber) {
      return NextResponse.json(
        { success: false, error: "Order number is required." },
        { status: 400 },
      );
    }

    const db = getAdminDb();
    const orderRef = db.collection("web_orders").doc(orderNumber);
    const snap = await orderRef.get();
    if (!snap.exists) {
      return NextResponse.json(
        { success: false, error: "Order not found." },
        { status: 404 },
      );
    }

    const existing = snap.data() as Record<string, unknown>;
    const now = new Date().toISOString();
    const adminActor = admin.email || admin.name || admin.uid;
    const patch: Record<string, unknown> = {
      updatedAt: now,
      updatedBy: adminActor,
    };

    const notes = Array.isArray(existing.orderNotes)
      ? [...(existing.orderNotes as Array<Record<string, unknown>>)]
      : [];

    const nextStatus = String(body.orderStatus ?? "")
      .trim()
      .toUpperCase();
    if (nextStatus) {
      if (!ALLOWED_ORDER_STATUSES.has(nextStatus)) {
        return NextResponse.json(
          { success: false, error: "Invalid order status." },
          { status: 400 },
        );
      }
      patch.orderStatus = nextStatus;

      const prevStatus = String(existing.orderStatus ?? "").toUpperCase();
      if (nextStatus !== prevStatus) {
        const prevHistory = Array.isArray(existing.trackingHistory)
          ? existing.trackingHistory
          : [];
        patch.trackingHistory = [
          ...prevHistory,
          {
            status: nextStatus,
            label: `Status updated to ${nextStatus.replace(/_/g, " ")}`,
            timestamp: now,
            by: adminActor,
          },
        ];
        notes.unshift({
          id: `note-${Date.now()}-status`,
          note: `Order status changed from ${prevStatus || "NEW"} to ${nextStatus}.`,
          type: "system",
          by: adminActor,
          createdAt: now,
        });
      }
    }

    const nextPayStatus = String(body.paymentStatus ?? "")
      .trim()
      .toUpperCase();
    if (nextPayStatus) {
      if (!ALLOWED_PAYMENT_STATUSES.has(nextPayStatus)) {
        return NextResponse.json(
          { success: false, error: "Invalid payment status." },
          { status: 400 },
        );
      }
      patch.paymentStatus = nextPayStatus;
      if (
        nextPayStatus !== String(existing.paymentStatus ?? "").toUpperCase()
      ) {
        notes.unshift({
          id: `note-${Date.now()}-pay`,
          note: `Payment status updated to ${nextPayStatus}.`,
          type: "system",
          by: adminActor,
          createdAt: now,
        });
      }
    }

    if (body.trackingId !== undefined) {
      patch.trackingId = String(body.trackingId).trim();
    }
    if (body.courierPartner !== undefined) {
      patch.courierPartner = String(body.courierPartner).trim();
    }
    if (body.invoiceNumber !== undefined) {
      patch.invoiceNumber = String(body.invoiceNumber).trim();
    }
    if (body.invoiceNotes !== undefined) {
      patch.invoiceNotes = String(body.invoiceNotes).trim();
    }
    if (body.billing && typeof body.billing === "object") {
      patch.billing = body.billing;
      if (body.billing.name) patch.customerName = String(body.billing.name);
      if (body.billing.email) patch.customerEmail = String(body.billing.email);
      if (body.billing.phone) patch.customerPhone = String(body.billing.phone);
    }
    if (body.shipping && typeof body.shipping === "object") {
      patch.shipping = body.shipping;
      if (body.shipping.addressLine)
        patch.addressLine = String(body.shipping.addressLine);
      if (body.shipping.city) patch.city = String(body.shipping.city);
      if (body.shipping.state) patch.state = String(body.shipping.state);
      if (body.shipping.pincode) patch.pincode = String(body.shipping.pincode);
    }

    const addedNoteText = String(body.newNote?.note ?? "").trim();
    if (addedNoteText) {
      notes.unshift({
        id: `note-${Date.now()}`,
        note: addedNoteText,
        type: body.newNote?.type === "customer" ? "customer" : "private",
        by: adminActor,
        createdAt: now,
      });
    }

    let emailSent = false;
    if (body.action === "send_email") {
      const recipientEmail = String(
        (patch.customerEmail ?? existing.customerEmail ?? "") as string,
      ).trim();
      if (!recipientEmail) {
        return NextResponse.json(
          { success: false, error: "Customer email is missing on this order." },
          { status: 400 },
        );
      }

      await sendOrderEmail({
        to: recipientEmail,
        customerName: String(
          patch.customerName ?? existing.customerName ?? "Customer",
        ),
        orderNumber,
        invoiceNumber: String(
          patch.invoiceNumber ??
            existing.invoiceNumber ??
            `INV-${orderNumber}`,
        ),
        orderStatus: String(
          patch.orderStatus ?? existing.orderStatus ?? "CONFIRMED",
        ),
        totalAmount: Number(existing.totalAmount ?? 0),
        courierPartner: String(
          patch.courierPartner ?? existing.courierPartner ?? "",
        ),
        trackingId: String(patch.trackingId ?? existing.trackingId ?? ""),
        items: Array.isArray(existing.items) ? existing.items : [],
      });

      emailSent = true;
      notes.unshift({
        id: `note-${Date.now()}-email`,
        note: `Order details email sent to ${recipientEmail}.`,
        type: "system",
        by: adminActor,
        createdAt: now,
      });
    }

    patch.orderNotes = notes.slice(0, 50);

    await orderRef.set(patch, { merge: true });

    await recordWebTrackingEvent({
      eventType: "order_created",
      orderNumber,
      phone: existing.customerPhone ? String(existing.customerPhone) : null,
      email: existing.customerEmail ? String(existing.customerEmail) : null,
      metadata: {
        action: body.action || "admin_order_update",
        admin: adminActor,
        orderStatus: patch.orderStatus ?? existing.orderStatus,
        paymentStatus: patch.paymentStatus ?? existing.paymentStatus,
      },
    });

    return NextResponse.json({
      success: true,
      emailSent,
      orderNumber,
      orderStatus: patch.orderStatus ?? existing.orderStatus,
      paymentStatus: patch.paymentStatus ?? existing.paymentStatus,
      trackingId: patch.trackingId ?? existing.trackingId ?? "",
      courierPartner: patch.courierPartner ?? existing.courierPartner ?? "",
      invoiceNumber: patch.invoiceNumber ?? existing.invoiceNumber ?? "",
      invoiceNotes: patch.invoiceNotes ?? existing.invoiceNotes ?? "",
      billing: patch.billing ?? existing.billing,
      shipping: patch.shipping ?? existing.shipping,
      orderNotes: patch.orderNotes,
    });
  } catch (error) {
    console.error("API /api/dashboard/orders PATCH error:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error ? error.message : "Failed to update order.",
      },
      { status: 500 },
    );
  }
}
