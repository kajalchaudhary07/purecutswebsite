import React from "react";
import Link from "next/link";
import {
  CheckCircle,
  Building2,
  PhoneCall,
  ArrowRight,
  ShieldCheck,
  Clock,
  AlertCircle,
  RefreshCcw,
} from "lucide-react";

import { isFirebaseAdminConfigured } from "@/lib/firebaseAdmin";
import { getOrderByNumber, type StoredOrder } from "@/lib/ordersFirestore";
import ClearCartOnSuccess from "./ClearCartOnSuccess";

export const dynamic = "force-dynamic";

interface OrderSuccessProps {
  searchParams: Promise<{
    orderNumber?: string;
    payment?: string;
  }>;
}

function formatAmount(value: number) {
  return `₹${value.toLocaleString("en-IN")}`;
}

export default async function OrderSuccessPage({
  searchParams,
}: OrderSuccessProps) {
  const sParams = await searchParams;
  const orderNumberParam = sParams.orderNumber?.trim() ?? "";
  const paymentParam = sParams.payment;

  let order: StoredOrder | null = null;

  if (orderNumberParam && isFirebaseAdminConfigured) {
    try {
      order = await getOrderByNumber(orderNumberParam);
    } catch (error) {
      console.error("Unable to load order for success page:", error);
    }
  }

  const isPaid = order?.paymentStatus === "PAID";
  const isFailed =
    order?.paymentStatus === "FAILED" || paymentParam === "failed";
  const isCod = order?.paymentMethod === "COD";
  const isPendingOnline =
    Boolean(order) && !isPaid && !isFailed && !isCod;

  const shouldClearCart =
    isPaid || isCod || (!order && paymentParam === "success");

  const banner = isFailed
    ? {
        icon: AlertCircle,
        iconClass: "bg-rose-100 text-rose-600",
        badgeClass: "text-rose-700 bg-rose-50",
        badge: "Payment Failed",
        title: "Payment Not Completed",
        description:
          "Your payment was not completed, so the order has not been confirmed. Your cart is still saved — you can try again.",
      }
    : isPendingOnline
      ? {
          icon: Clock,
          iconClass: "bg-amber-100 text-amber-600",
          badgeClass: "text-amber-700 bg-amber-50",
          badge: "Payment Pending",
          title: "We Are Confirming Your Payment",
          description:
            "Your payment is being processed by the bank. This order will be confirmed automatically once PayU confirms the payment.",
        }
      : {
          icon: CheckCircle,
          iconClass: "bg-emerald-100 text-emerald-600",
          badgeClass: "text-emerald-700 bg-emerald-50",
          badge: isPaid ? "Payment Successful" : "Order Confirmed",
          title: isPaid
            ? "Payment Received — Thank You!"
            : "Thank You for Shopping at PureCuts!",
          description: isCod
            ? "Your order is confirmed. Please pay by cash or UPI when your package arrives."
            : "Your salon supplies have been booked and routed to our Wagholi, Pune fulfillment center.",
        };

  const BannerIcon = banner.icon;

  return (
    <main className="min-h-screen bg-slate-100/60 py-12 px-4 sm:px-6">
      {shouldClearCart && <ClearCartOnSuccess />}

      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-white rounded-3xl p-8 sm:p-10 border border-slate-200 shadow-sm text-center">
          <div
            className={`w-20 h-20 rounded-3xl flex items-center justify-center mx-auto mb-5 shadow-inner ${banner.iconClass}`}
          >
            <BannerIcon className="w-10 h-10" />
          </div>

          <span
            className={`text-xs font-extrabold uppercase tracking-widest px-3 py-1 rounded-full ${banner.badgeClass}`}
          >
            {banner.badge}
          </span>

          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-2 mb-2">
            {banner.title}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
            {banner.description}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 my-8 text-left bg-slate-50 p-4 rounded-2xl border border-slate-100 text-xs">
            <div>
              <span className="text-slate-400 block text-[11px]">
                Order Number
              </span>
              <strong className="text-slate-900 font-extrabold text-sm break-all">
                {order?.orderNumber || orderNumberParam || "Not available"}
              </strong>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">
                Order Status
              </span>
              <strong
                className={
                  isFailed
                    ? "text-rose-600 font-bold"
                    : isPaid || isCod
                      ? "text-emerald-700 font-bold"
                      : "text-amber-700 font-bold"
                }
              >
                {isFailed
                  ? "Payment Failed"
                  : isPendingOnline
                    ? "Payment Pending"
                    : "Confirmed"}
              </strong>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <span className="text-slate-400 block text-[11px]">
                {order ? "Total Payable" : "Estimated Arrival"}
              </span>
              <strong className="text-emerald-700 font-bold">
                {order
                  ? formatAmount(order.totalAmount)
                  : "Within 24-48 Hours"}
              </strong>
            </div>

            {order && (
              <>
                <div>
                  <span className="text-slate-400 block text-[11px]">
                    Payment Method
                  </span>
                  <strong className="text-slate-900 font-bold">
                    {order.paymentMethod === "COD"
                      ? "Cash on Delivery"
                      : order.paymentMethod === "CARD"
                        ? "Card / NetBanking"
                        : "UPI"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">
                    Payment Status
                  </span>
                  <strong
                    className={
                      order.paymentStatus === "PAID"
                        ? "text-emerald-700 font-bold"
                        : order.paymentStatus === "FAILED"
                          ? "text-rose-600 font-bold"
                          : "text-amber-700 font-bold"
                    }
                  >
                    {order.paymentStatus === "PAID"
                      ? "Paid"
                      : order.paymentStatus === "FAILED"
                        ? "Failed"
                        : order.paymentMethod === "COD"
                          ? "Pay on Delivery"
                          : "Pending"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">
                    Items
                  </span>
                  <strong className="text-slate-900 font-bold">
                    {order.items.reduce(
                      (sum, item) => sum + item.quantity,
                      0,
                    )}{" "}
                    {order.items.length === 1 ? "item" : "items"}
                  </strong>
                </div>
              </>
            )}
          </div>

          {order && (
            <div className="py-4 border-t border-b border-slate-100 text-left">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
                Order Items
              </h3>
              <ul className="space-y-2">
                {order.items.map((item, index) => (
                  <li
                    key={`${item.productId}-${index}`}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="text-slate-700 font-semibold truncate">
                      {item.name}
                      {item.variantName ? ` · ${item.variantName}` : ""}
                    </span>
                    <span className="text-slate-500 shrink-0">
                      {item.quantity} × {formatAmount(item.price)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!isFailed && (
            <div className="py-4 border-b border-slate-100">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-6 text-left">
                Fulfillment & Dispatch Pipeline
              </h3>
              <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                <div className="flex flex-col items-center">
                  <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold mb-1 shadow-sm">
                    ✓
                  </div>
                  <span className="font-bold text-slate-800">Confirmed</span>
                  <span className="text-[10px] text-slate-400">
                    Inventory Reserved
                  </span>
                </div>
                <div className="flex flex-col items-center">
                  <div className="w-8 h-8 rounded-full bg-[#795BCB] text-white flex items-center justify-center font-bold mb-1">
                    2
                  </div>
                  <span className="font-bold text-slate-800">Packing</span>
                  <span className="text-[10px] text-slate-400">
                    Wagholi Pune Hub
                  </span>
                </div>
                <div className="flex flex-col items-center">
                  <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center font-bold mb-1">
                    3
                  </div>
                  <span className="font-medium text-slate-500">In Transit</span>
                  <span className="text-[10px] text-slate-400">
                    Express Courier
                  </span>
                </div>
                <div className="flex flex-col items-center">
                  <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center font-bold mb-1">
                    4
                  </div>
                  <span className="font-medium text-slate-500">Delivered</span>
                  <span className="text-[10px] text-slate-400">
                    Doorstep Handover
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            {isFailed ? (
              <Link
                href="/checkout"
                className="w-full sm:w-auto px-6 py-3.5 bg-[#795BCB] hover:bg-[#6246B0] font-black text-xs sm:text-sm rounded-xl transition flex items-center justify-center gap-2"
              >
                <RefreshCcw className="w-4 h-4 text-white" />
                <span className="text-white">Retry Payment</span>
              </Link>
            ) : (
              <Link
                href="/category/all"
                className="w-full sm:w-auto px-6 py-3.5 bg-[#795BCB] hover:bg-[#795BCB] text-slate-950 font-black text-xs sm:text-sm rounded-xl transition flex items-center justify-center gap-2"
              >
                <span className="text-white">Continue Shopping</span>
                <ArrowRight className="w-4 h-4 text-white" />
              </Link>
            )}
            <Link
              href="/account/orders"
              className="w-full sm:w-auto px-6 py-3.5 bg-slate-900 hover:bg-black text-white font-bold text-xs sm:text-sm rounded-xl transition flex items-center justify-center gap-2"
            >
              <span className="text-white">View All My Orders</span>
            </Link>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5 text-amber-600" /> Wagholi
              Domkhel Rd Warehouse
            </span>
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Secure
              Payments by PayU
            </span>
            <span className="flex items-center gap-1">
              <PhoneCall className="w-3.5 h-3.5 text-emerald-600" /> Support:
              +91 9579177826
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}
