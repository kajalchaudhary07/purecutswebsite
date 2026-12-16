"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { auth, isFirebaseConfigured } from "@/lib/firebase";
import DeliverySettings from "./DeliverySettings";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  IndianRupee,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Menu,
  MessageCircle,
  MonitorSmartphone,
  Package,
  Pencil,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Star,
  Tag,
  Truck,
  Users,
  X,
  XCircle,
} from "lucide-react";
import {
  BannersTabPanel,
  CouponsTabPanel,
  ProductsTabPanel,
  ReviewsTabPanel,
  type CatalogBanner,
  type CatalogCoupon,
  type CatalogProduct,
  type CatalogReview,
} from "./CatalogTabs";

type AdminInfo = {
  uid: string;
  email: string;
  name: string;
  role: string;
};

type DashboardStats = {
  totalOrders: number;
  totalRevenue: number;
  paidRevenue: number;
  codOrders: number;
  totalUsers: number;
  totalVerifications: number;
  pendingVerifications: number;
  kycRecommendationThreshold: number;
};

type DashboardOrderItem = {
  productId: number | string;
  name: string;
  brand?: string;
  price: number;
  quantity: number;
  image?: string;
  volumeSize?: string;
};

type AddressBlock = {
  name: string;
  salonName?: string | null;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  email?: string;
  phone: string;
};

type OrderNote = {
  id: string;
  note: string;
  type: "private" | "customer" | "system";
  by: string;
  createdAt: string;
};

type DashboardOrder = {
  id: string;
  orderNumber: string;
  invoiceNumber: string;
  invoiceNotes: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerIp: string;
  deviceType: string;
  origin: string;
  customerType: string;
  salonName: string | null;
  gstNumber: string | null;
  udyamNumber: string | null;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  billing: AddressBlock;
  shipping: AddressBlock;
  subtotal: number;
  discount: number;
  couponCode: string | null;
  deliveryFee: number;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  payuTxnId: string | null;
  payuMihpayId: string | null;
  trackingId: string;
  courierPartner: string;
  items: DashboardOrderItem[];
  orderNotes: OrderNote[];
  customerHistory: {
    totalOrders: number;
    totalRevenue: number;
    averageOrderValue: number;
  };
  createdAt: string;
  updatedAt: string;
};

type DashboardUser = {
  uid: string;
  name: string;
  email: string;
  phone: string;
  accountType: string;
  emailVerified: boolean;
  salonName: string;
  gstin: string;
  udyamNumber: string;
  isVerified: boolean;
  city: string;
  pincode: string;
  createdAt: string;
};

type DashboardVerification = {
  id: string;
  type: string;
  gstNumber: string | null;
  udyamNumber: string | null;
  salonName: string | null;
  phone: string | null;
  userId: string | null;
  verificationStatus: string;
  gstState: string | null;
  gstEntityType: string | null;
  udyamState: string | null;
  reviewedBy: string | null;
  reviewedAt: string;
  accountMatched: boolean | null;
  source: string;
  createdAt: string;
  updatedAt: string;
};

type DashboardTrackingLog = {
  id: string;
  eventType: string;
  email: string | null;
  phone: string | null;
  orderNumber: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
};

type TabKey =
  | "overview"
  | "orders"
  | "customers"
  | "verifications"
  | "products"
  | "coupons"
  | "banners"
  | "reviews"
  | "delivery"
  | "activity";

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=200&q=80";

function formatIstDateTime(iso: string): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function splitIstDateAndTime(iso: string): {
  date: string;
  hour: string;
  minute: string;
} {
  if (!iso) return { date: "—", hour: "00", minute: "00" };
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date(iso));
    const map: Record<string, string> = {};
    for (const p of parts) map[p.type] = p.value;
    return {
      date: `${map.year}-${map.month}-${map.day}`,
      hour: map.hour || "00",
      minute: map.minute || "00",
    };
  } catch {
    return { date: "—", hour: "00", minute: "00" };
  }
}

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN")}`;
}

export default function DashboardClient() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [admin, setAdmin] = useState<AdminInfo | null>(null);

  // Admin Login state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");

  // Dashboard Data state
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [orders, setOrders] = useState<DashboardOrder[]>([]);
  const [users, setUsers] = useState<DashboardUser[]>([]);
  const [verifications, setVerifications] = useState<DashboardVerification[]>([]);
  const [trackingLogs, setTrackingLogs] = useState<DashboardTrackingLog[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [catalogCoupons, setCatalogCoupons] = useState<CatalogCoupon[]>([]);
  const [catalogBanners, setCatalogBanners] = useState<CatalogBanner[]>([]);
  const [catalogReviews, setCatalogReviews] = useState<CatalogReview[]>([]);

  // Filters & Selection
  const [searchQuery, setSearchQuery] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>("ALL");
  const [selectedOrderNo, setSelectedOrderNo] = useState<string | null>(null);

  // Selected Order Detail Editable State
  const [detailDraft, setDetailDraft] = useState<{
    orderStatus: string;
    paymentStatus: string;
    courierPartner: string;
    trackingId: string;
    invoiceNumber: string;
    invoiceNotes: string;
    billing: AddressBlock;
    shipping: AddressBlock;
  } | null>(null);
  const [editingBilling, setEditingBilling] = useState(false);
  const [editingShipping, setEditingShipping] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState(false);
  const [orderAction, setOrderAction] = useState<
    "update" | "send_email" | "whatsapp"
  >("update");
  const [newNoteText, setNewNoteText] = useState("");
  const [newNoteType, setNewNoteType] = useState<"private" | "customer">(
    "private",
  );
  const [savingDetail, setSavingDetail] = useState(false);
  const [showInvoicePreview, setShowInvoicePreview] = useState(false);
  const [reviewingDocId, setReviewingDocId] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const loadCatalogData = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/catalog", {
        credentials: "include",
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setCatalogProducts(data.products ?? []);
        setCatalogCoupons(data.coupons ?? []);
        setCatalogBanners(data.banners ?? []);
        setCatalogReviews(data.reviews ?? []);
      }
    } catch {}
  }, []);

  const loadDashboardData = useCallback(async () => {
    setLoadingData(true);
    setDataError("");
    try {
      const [overviewRes, catalogRes] = await Promise.all([
        fetch("/api/dashboard/overview", {
          credentials: "include",
          cache: "no-store",
        }),
        fetch("/api/dashboard/catalog", {
          credentials: "include",
          cache: "no-store",
        }),
      ]);
      const data = await overviewRes.json().catch(() => ({}));
      const catalogData = await catalogRes.json().catch(() => ({}));

      if (overviewRes.status === 401) {
        setAdmin(null);
        return;
      }
      if (!overviewRes.ok || !data.success) {
        throw new Error(data.error || "Unable to load dashboard data.");
      }

      setAdmin(data.admin);
      setStats(data.stats);
      setOrders(data.orders ?? []);
      setUsers(data.users ?? []);
      setVerifications(data.verifications ?? []);
      setTrackingLogs(data.trackingLogs ?? []);

      if (catalogRes.ok && catalogData.success) {
        setCatalogProducts(catalogData.products ?? []);
        setCatalogCoupons(catalogData.coupons ?? []);
        setCatalogBanners(catalogData.banners ?? []);
        setCatalogReviews(catalogData.reviews ?? []);
      }
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : "Failed to load dashboard.",
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/dashboard/auth", {
          credentials: "include",
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (active && data?.admin) {
          setAdmin(data.admin);
          await loadDashboardData();
        }
      } finally {
        if (active) setCheckingAuth(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadDashboardData]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.orderNumber === selectedOrderNo) || null,
    [orders, selectedOrderNo],
  );

  const openOrderDetail = (order: DashboardOrder) => {
    setSelectedOrderNo(order.orderNumber);
    setDetailDraft({
      orderStatus: order.orderStatus || "CONFIRMED",
      paymentStatus: order.paymentStatus || "PENDING",
      courierPartner: order.courierPartner || "",
      trackingId: order.trackingId || "",
      invoiceNumber: order.invoiceNumber || `INV-${order.orderNumber}`,
      invoiceNotes: order.invoiceNotes || "",
      billing: { ...order.billing },
      shipping: { ...order.shipping },
    });
    setEditingBilling(false);
    setEditingShipping(false);
    setEditingInvoice(false);
    setOrderAction("update");
    setNewNoteText("");
  };

  const handleAdminSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");

    if (!isFirebaseConfigured || !auth) {
      setLoginError("Firebase client is not configured in environment.");
      return;
    }

    const email = loginEmail.trim();
    if (!email || !loginPassword) {
      setLoginError("Please enter your admin email and password.");
      return;
    }

    setLoginLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email, loginPassword);
      const idToken = await cred.user.getIdToken();

      const res = await fetch("/api/dashboard/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ idToken }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        await signOut(auth).catch(() => {});
        throw new Error(
          data.error || "This account is not authorized as an admin.",
        );
      }

      setAdmin(data.admin);
      setLoginPassword("");
      await loadDashboardData();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Invalid admin credentials.";
      if (message.includes("auth/invalid-credential")) {
        setLoginError("Incorrect email or password.");
      } else {
        setLoginError(message);
      }
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/dashboard/auth?lock=1", {
      method: "DELETE",
      credentials: "include",
    }).catch(() => {});
    if (auth) {
      await signOut(auth).catch(() => {});
    }
    setAdmin(null);
    setOrders([]);
    setUsers([]);
    setVerifications([]);
    setTrackingLogs([]);
    setSelectedOrderNo(null);
    window.location.href = "/";
  };

  const submitOrderPatch = async (extra?: {
    action?: "send_email";
    newNote?: { note: string; type: "private" | "customer" };
    paymentStatus?: string;
    orderStatus?: string;
  }) => {
    if (!selectedOrder || !detailDraft) return;
    setSavingDetail(true);
    try {
      const res = await fetch("/api/dashboard/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          orderNumber: selectedOrder.orderNumber,
          orderStatus: extra?.orderStatus ?? detailDraft.orderStatus,
          paymentStatus: extra?.paymentStatus ?? detailDraft.paymentStatus,
          courierPartner: detailDraft.courierPartner,
          trackingId: detailDraft.trackingId,
          invoiceNumber: detailDraft.invoiceNumber,
          invoiceNotes: detailDraft.invoiceNotes,
          billing: detailDraft.billing,
          shipping: detailDraft.shipping,
          newNote: extra?.newNote,
          action: extra?.action,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update order.");
      }

      setOrders((prev) =>
        prev.map((o) =>
          o.orderNumber === selectedOrder.orderNumber
            ? {
                ...o,
                orderStatus: data.orderStatus,
                paymentStatus: data.paymentStatus,
                courierPartner: data.courierPartner,
                trackingId: data.trackingId,
                invoiceNumber: data.invoiceNumber,
                invoiceNotes: data.invoiceNotes,
                billing: data.billing || o.billing,
                shipping: data.shipping || o.shipping,
                orderNotes: data.orderNotes || o.orderNotes,
              }
            : o,
        ),
      );

      setDetailDraft((prev) =>
        prev
          ? {
              ...prev,
              orderStatus: data.orderStatus,
              paymentStatus: data.paymentStatus,
            }
          : prev,
      );
      setEditingBilling(false);
      setEditingShipping(false);
      setEditingInvoice(false);

      if (extra?.action === "send_email") {
        notify(`Order details email sent to ${selectedOrder.customerEmail}!`);
      } else if (extra?.newNote) {
        setNewNoteText("");
        notify("Order note added!");
      } else {
        notify(`Order #${selectedOrder.orderNumber} updated!`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setSavingDetail(false);
    }
  };

  const handleOrderActionSubmit = async () => {
    if (!selectedOrder || !detailDraft) return;
    if (orderAction === "whatsapp") {
      const msg = detailDraft.trackingId
        ? `Hi ${selectedOrder.customerName}, your PureCuts Order #${selectedOrder.orderNumber} has been dispatched${detailDraft.courierPartner ? ` via ${detailDraft.courierPartner}` : ""}. Tracking ID: ${detailDraft.trackingId}. Thank you for shopping with PureCuts!`
        : `Hi ${selectedOrder.customerName}, update on your PureCuts Order #${selectedOrder.orderNumber}: status is ${detailDraft.orderStatus.replace(/_/g, " ")}.`;
      window.open(
        `https://wa.me/91${selectedOrder.customerPhone}?text=${encodeURIComponent(msg)}`,
        "_blank",
        "noopener,noreferrer",
      );
      await submitOrderPatch();
      return;
    }

    if (orderAction === "send_email") {
      await submitOrderPatch({ action: "send_email" });
      return;
    }

    await submitOrderPatch();
  };

  const handleReviewVerification = async (
    docId: string,
    action: "approve" | "reject",
  ) => {
    setReviewingDocId(docId);
    try {
      const res = await fetch("/api/dashboard/verifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ docId, action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update verification.");
      }

      setVerifications((prev) =>
        prev.map((v) =>
          v.id === docId
            ? {
                ...v,
                verificationStatus: data.verificationStatus,
                reviewedBy: data.reviewedBy,
                reviewedAt: data.reviewedAt,
                accountMatched: data.accountMatched,
              }
            : v,
        ),
      );
      notify(
        action === "approve"
          ? (data.accountMatched ? "Salon approved and customer account updated." : "Request approved, but no customer account was matched. Check the phone number.")
          : `Rejected ${docId}.`,
      );
      void loadDashboardData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setReviewingDocId(null);
    }
  };

  const q = searchQuery.trim().toLowerCase();

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (
        orderStatusFilter !== "ALL" &&
        o.orderStatus.toUpperCase() !== orderStatusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q) ||
        (o.salonName || "").toLowerCase().includes(q)
      );
    });
  }, [orders, orderStatusFilter, q]);

  const filteredVerifications = useMemo(() => {
    if (!q) return verifications;
    return verifications.filter(
      (v) =>
        (v.gstNumber || "").toLowerCase().includes(q) ||
        (v.udyamNumber || "").toLowerCase().includes(q) ||
        (v.salonName || "").toLowerCase().includes(q) ||
        (v.phone || "").toLowerCase().includes(q),
    );
  }, [verifications, q]);

  const filteredUsers = useMemo(() => {
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.salonName.toLowerCase().includes(q),
    );
  }, [users, q]);

  if (checkingAuth) {
    return (
      <main className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="text-center space-y-3 text-white">
          <Loader2 className="w-8 h-8 animate-spin text-[#9A37D8] mx-auto" />
          <p className="text-sm font-semibold text-slate-300">
            Checking admin session...
          </p>
        </div>
      </main>
    );
  }

  if (!admin) {
    return (
      <main className="min-h-screen bg-gradient-to-br from-slate-950 via-[#1b1433] to-slate-900 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-3xl p-8 shadow-2xl border border-slate-200 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-[#795BCB] text-white flex items-center justify-center mx-auto shadow-lg shadow-purple-500/25">
              <Lock className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-black text-slate-900">
              PureCuts Website Dashboard
            </h1>
            <p className="text-xs text-slate-500">
              Sign in with your Firebase Admin account (`admins` collection) to
              manage website orders, salons &amp; verifications.
            </p>
          </div>

          <form onSubmit={handleAdminSignIn} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Admin Email
              </label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="admin@purecuts.in"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#795BCB]/30 focus:border-[#795BCB]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#795BCB]/30 focus:border-[#795BCB]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {loginError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full py-3 bg-[#795BCB] hover:bg-[#6246B0] text-white font-black text-sm rounded-xl transition flex items-center justify-center gap-2 shadow-md disabled:opacity-60 cursor-pointer"
            >
              {loginLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying Admin...</span>
                </>
              ) : (
                <span>Sign In to Dashboard</span>
              )}
            </button>
          </form>

          <div className="text-center pt-2 border-t border-slate-100">
            <Link
              href="/"
              className="text-xs font-semibold text-slate-500 hover:text-[#795BCB]"
            >
              ← Back to PureCuts Storefront
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const sidebarItems: Array<{
    key: TabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { key: "overview", label: "Dashboard Home", icon: LayoutDashboard },
    { key: "delivery", label: "Delivery charges", icon: Truck },
    { key: "orders", label: "Orders", icon: ShoppingBag, badge: orders.length },
    {
      key: "customers",
      label: "Customers",
      icon: Users,
      badge: users.length,
    },
    {
      key: "verifications",
      label: "GST & UDYAM",
      icon: ShieldCheck,
      badge: stats?.pendingVerifications || undefined,
    },
    {
      key: "products",
      label: "Products",
      icon: Package,
      badge: catalogProducts.length || undefined,
    },
    {
      key: "coupons",
      label: "Coupons",
      icon: Tag,
      badge: catalogCoupons.length || undefined,
    },
    {
      key: "banners",
      label: "Banners",
      icon: ImageIcon,
      badge: catalogBanners.length || undefined,
    },
    {
      key: "reviews",
      label: "Reviews",
      icon: Star,
      badge: catalogReviews.length || undefined,
    },
    { key: "activity", label: "Activity Logs", icon: Activity },
  ];

  const activeTitle =
    selectedOrder
      ? `Order #${selectedOrder.orderNumber}`
      : sidebarItems.find((i) => i.key === activeTab)?.label || "Dashboard";

  return (
    <div className="min-h-screen bg-slate-100 flex">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-bold px-4 py-3 rounded-xl shadow-xl border border-slate-700">
          {toast}
        </div>
      )}

      {/* Mobile Sidebar Overlay */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* LEFT SIDEBAR */}
      <aside
        className={`fixed md:sticky top-0 left-0 z-50 h-screen w-52 shrink-0 bg-slate-950 text-white flex flex-col border-r border-slate-800 transition-transform duration-200 ${
          mobileSidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#795BCB] to-[#9A37D8] flex items-center justify-center font-black text-base shrink-0">
              P
            </div>
            <div className="min-w-0">
              <p className="text-sm font-black truncate">PureCuts Admin</p>
              <span className="text-[10px] font-bold uppercase text-purple-300">
                {admin.role}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1 text-xs font-bold">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveTab(item.key);
                  setSelectedOrderNo(null);
                  setMobileSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl transition cursor-pointer ${
                  isActive
                    ? "bg-[#795BCB] text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-900 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-2 text-xs">
          <div className="px-2 py-1.5 rounded-xl bg-slate-900/90">
            <p className="font-bold text-white truncate">{admin.name}</p>
            <p className="text-[11px] text-slate-400 truncate">{admin.email}</p>
          </div>

          <Link
            href="/"
            target="_blank"
            className="w-full px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 font-bold flex items-center justify-between transition"
          >
            <span>Open Storefront</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full px-3 py-2 rounded-xl bg-rose-600/90 hover:bg-rose-600 text-white font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out &amp; Lock</span>
          </button>
        </div>
      </aside>

      {/* RIGHT CONTENT SHELL */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-slate-200 sticky top-0 z-30 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="md:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-base sm:text-lg font-black text-slate-900 truncate">
              {activeTitle}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => void loadDashboardData()}
            disabled={loadingData}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingData ? "animate-spin" : ""}`}
            />
            <span>Refresh Data</span>
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 space-y-6 max-w-7xl w-full mx-auto">
        {dataError && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold p-4 rounded-2xl flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{dataError}</span>
          </div>
        )}

        {/* TAB 0: OVERVIEW */}
        {activeTab === "delivery" && <DeliverySettings />}
        {activeTab === "overview" && stats && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>Total Website Revenue</span>
                  <IndianRupee className="w-4 h-4 text-[#795BCB]" />
                </div>
                <p className="text-2xl font-black text-slate-900 mt-2">
                  {formatInr(stats.totalRevenue)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  PayU Paid:{" "}
                  <strong className="text-emerald-700">
                    {formatInr(stats.paidRevenue)}
                  </strong>
                </p>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>Website Orders</span>
                  <Package className="w-4 h-4 text-emerald-600" />
                </div>
                <p className="text-2xl font-black text-slate-900 mt-2">
                  {stats.totalOrders}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  COD Orders:{" "}
                  <strong className="text-slate-800">{stats.codOrders}</strong>
                </p>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>Registered Customers</span>
                  <Users className="w-4 h-4 text-blue-600" />
                </div>
                <p className="text-2xl font-black text-slate-900 mt-2">
                  {stats.totalUsers}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Verified Salons:{" "}
                  <strong className="text-[#795BCB]">
                    {users.filter((u) => u.isVerified).length}
                  </strong>
                </p>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                  <span>GST / UDYAM Requests</span>
                  <Building2 className="w-4 h-4 text-amber-600" />
                </div>
                <p className="text-2xl font-black text-slate-900 mt-2">
                  {stats.totalVerifications}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Awaiting Review:{" "}
                  <strong className="text-amber-700">
                    {stats.pendingVerifications}
                  </strong>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Recent Orders */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h2 className="text-sm font-black text-slate-900">
                    Recent Website Orders
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab("orders")}
                    className="text-[#795BCB] font-bold hover:underline cursor-pointer"
                  >
                    View All →
                  </button>
                </div>
                {orders.slice(0, 5).map((o) => (
                  <div
                    key={o.orderNumber}
                    onClick={() => {
                      setActiveTab("orders");
                      openOrderDetail(o);
                    }}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-purple-50/50 cursor-pointer border border-slate-100"
                  >
                    <div className="min-w-0">
                      <p className="font-black text-[#795BCB]">
                        #{o.orderNumber}
                      </p>
                      <p className="text-slate-600 truncate">
                        {o.customerName} • {o.paymentMethod}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-black text-slate-900">
                        {formatInr(o.totalAmount)}
                      </p>
                      <span className="text-[10px] font-bold text-slate-500">
                        {o.orderStatus}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Store Summary */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs">
                <h2 className="text-sm font-black text-slate-900 border-b border-slate-100 pb-3">
                  Catalog &amp; Storefront Controls
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab("products")}
                    className="p-4 rounded-xl bg-slate-50 hover:bg-purple-50 border border-slate-200 text-left transition cursor-pointer"
                  >
                    <p className="font-bold text-slate-500">Products</p>
                    <p className="text-lg font-black text-slate-900 mt-1">
                      {catalogProducts.length}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("coupons")}
                    className="p-4 rounded-xl bg-slate-50 hover:bg-purple-50 border border-slate-200 text-left transition cursor-pointer"
                  >
                    <p className="font-bold text-slate-500">Coupons</p>
                    <p className="text-lg font-black text-slate-900 mt-1">
                      {catalogCoupons.length}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("banners")}
                    className="p-4 rounded-xl bg-slate-50 hover:bg-purple-50 border border-slate-200 text-left transition cursor-pointer"
                  >
                    <p className="font-bold text-slate-500">Banners</p>
                    <p className="text-lg font-black text-slate-900 mt-1">
                      {catalogBanners.length}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("reviews")}
                    className="p-4 rounded-xl bg-slate-50 hover:bg-purple-50 border border-slate-200 text-left transition cursor-pointer"
                  >
                    <p className="font-bold text-slate-500">Reviews</p>
                    <p className="text-lg font-black text-slate-900 mt-1">
                      {catalogReviews.length}
                    </p>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 1: ORDERS LIST OR SELECTED ORDER DETAIL */}
        {activeTab === "orders" && !selectedOrder && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by order #, phone, name, email, or salon..."
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#795BCB]"
                />
              </div>

              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none"
              >
                <option value="ALL">All Statuses</option>
                <option value="PAYMENT_PENDING">Payment Pending</option>
                <option value="CONFIRMED">Confirmed / Processing</option>
                <option value="PACKED">Packed</option>
                <option value="IN_TRANSIT">In Transit</option>
                <option value="DELIVERED">Delivered</option>
                <option value="CANCELLED">Cancelled</option>
                <option value="REFUNDED">Refunded</option>
              </select>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
                    <tr>
                      <th className="py-3.5 px-4">Order</th>
                      <th className="py-3.5 px-4">Date</th>
                      <th className="py-3.5 px-4">Customer</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Payment</th>
                      <th className="py-3.5 px-4 text-right">Total</th>
                      <th className="py-3.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-10 text-center text-slate-500"
                        >
                          No website orders match this filter yet.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((order) => (
                        <tr
                          key={order.orderNumber}
                          onClick={() => openOrderDetail(order)}
                          className="hover:bg-purple-50/40 cursor-pointer transition"
                        >
                          <td className="py-3.5 px-4">
                            <span className="font-black text-[#795BCB] hover:underline">
                              #{order.orderNumber}
                            </span>
                            <p className="text-[10px] text-slate-400">
                              Inv: {order.invoiceNumber}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                            {formatIstDateTime(order.createdAt)}
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-bold text-slate-900">
                              {order.customerName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              +91 {order.customerPhone} •{" "}
                              {order.customerType === "SALON_OWNER"
                                ? "Salon Owner"
                                : "Local Customer"}
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                                order.orderStatus === "DELIVERED"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : order.orderStatus === "CANCELLED" ||
                                      order.orderStatus === "REFUNDED"
                                    ? "bg-rose-100 text-rose-800"
                                    : "bg-purple-100 text-[#795BCB]"
                              }`}
                            >
                              {order.orderStatus.replace(/_/g, " ")}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                                order.paymentStatus === "PAID"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : order.paymentStatus === "FAILED" ||
                                      order.paymentStatus === "REFUNDED"
                                    ? "bg-rose-100 text-rose-800"
                                    : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {order.paymentMethod} • {order.paymentStatus}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-black text-slate-900">
                            {formatInr(order.totalAmount)}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openOrderDetail(order);
                              }}
                              className="px-3 py-1.5 bg-slate-900 hover:bg-black text-white text-[11px] font-bold rounded-lg transition cursor-pointer"
                            >
                              View Details →
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* WOOCOMMERCE-STYLE ORDER DETAIL VIEW */}
        {activeTab === "orders" && selectedOrder && detailDraft && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setSelectedOrderNo(null)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-[#795BCB] bg-white px-3.5 py-2 rounded-xl border border-slate-200 shadow-2xs cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to All Orders</span>
              </button>

              <button
                type="button"
                onClick={() => setShowInvoicePreview(true)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#795BCB] bg-purple-50 hover:bg-purple-100 px-3.5 py-2 rounded-xl border border-purple-200 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Tax Invoice</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* LEFT MAIN COLUMN (8 cols) */}
              <div className="lg:col-span-8 space-y-5">
                {/* Order Details Card */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
                  <div>
                    <h2 className="text-xl font-black text-slate-900">
                      Order #{selectedOrder.orderNumber} details
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Payment via{" "}
                      <strong className="text-slate-700">
                        {selectedOrder.paymentMethod === "COD"
                          ? "Cash on delivery"
                          : `${selectedOrder.paymentMethod} (PayU)`}
                      </strong>{" "}
                      ({selectedOrder.paymentStatus}).
                      {selectedOrder.customerIp
                        ? ` Customer IP: ${selectedOrder.customerIp}`
                        : ""}
                      {selectedOrder.payuTxnId
                        ? ` · Txn: ${selectedOrder.payuTxnId}`
                        : ""}
                    </p>
                  </div>

                  {/* 3-Column General / Billing / Shipping */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2 border-t border-slate-100 text-xs">
                    {/* General */}
                    <div className="space-y-3">
                      <h3 className="font-black text-slate-900 text-sm">
                        General
                      </h3>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 mb-1">
                          Date created:
                        </label>
                        {(() => {
                          const { date, hour, minute } = splitIstDateAndTime(
                            selectedOrder.createdAt,
                          );
                          return (
                            <div className="flex items-center gap-1 text-xs">
                              <input
                                type="text"
                                readOnly
                                value={date}
                                className="w-24 px-2 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-700 font-mono text-[11px]"
                              />
                              <span className="text-slate-400">@</span>
                              <input
                                type="text"
                                readOnly
                                value={hour}
                                className="w-9 px-1.5 py-1.5 text-center rounded-lg border border-slate-300 bg-slate-50 text-slate-700 font-mono text-[11px]"
                              />
                              <span className="text-slate-400">:</span>
                              <input
                                type="text"
                                readOnly
                                value={minute}
                                className="w-9 px-1.5 py-1.5 text-center rounded-lg border border-slate-300 bg-slate-50 text-slate-700 font-mono text-[11px]"
                              />
                            </div>
                          );
                        })()}
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 mb-1">
                          Status:
                        </label>
                        <select
                          value={detailDraft.orderStatus}
                          onChange={(e) =>
                            setDetailDraft({
                              ...detailDraft,
                              orderStatus: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-semibold text-slate-900 focus:outline-none focus:border-[#795BCB]"
                        >
                          <option value="PAYMENT_PENDING">
                            Payment Pending
                          </option>
                          <option value="CONFIRMED">
                            Confirmed / Processing
                          </option>
                          <option value="PACKED">Packed</option>
                          <option value="IN_TRANSIT">In Transit</option>
                          <option value="DELIVERED">Delivered</option>
                          <option value="CANCELLED">Cancelled</option>
                          <option value="REFUNDED">Refunded</option>
                        </select>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[11px] font-bold text-slate-500">
                            Customer:
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery(selectedOrder.customerPhone);
                              setSelectedOrderNo(null);
                            }}
                            className="text-[11px] font-semibold text-[#795BCB] hover:underline cursor-pointer"
                          >
                            View other orders →
                          </button>
                        </div>
                        <div className="px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-800 font-semibold">
                          {selectedOrder.customerName} (+91{" "}
                          {selectedOrder.customerPhone})
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1">
                          Type:{" "}
                          <strong>
                            {selectedOrder.customerType === "SALON_OWNER"
                              ? "Salon Owner"
                              : "Local Customer"}
                          </strong>
                        </p>
                      </div>
                    </div>

                    {/* Billing */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="font-black text-slate-900 text-sm">
                          Billing
                        </h3>
                        <button
                          type="button"
                          onClick={() => setEditingBilling((v) => !v)}
                          className="text-slate-400 hover:text-[#795BCB] p-1 cursor-pointer"
                          title="Edit billing details"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {!editingBilling ? (
                        <div className="space-y-2 text-slate-700 leading-relaxed">
                          <div>
                            <p className="font-semibold text-slate-900">
                              {detailDraft.billing.name}
                            </p>
                            {detailDraft.billing.salonName && (
                              <p className="text-[#795BCB] font-semibold">
                                {detailDraft.billing.salonName}
                              </p>
                            )}
                            <p>{detailDraft.billing.addressLine}</p>
                            <p>
                              {detailDraft.billing.city}{" "}
                              {detailDraft.billing.pincode}
                            </p>
                            <p>{detailDraft.billing.state}</p>
                            {(selectedOrder.gstNumber ||
                              selectedOrder.udyamNumber) && (
                              <p className="text-[11px] font-mono text-slate-600 mt-1">
                                {selectedOrder.gstNumber &&
                                  `GSTIN: ${selectedOrder.gstNumber}`}
                                {selectedOrder.udyamNumber &&
                                  ` UDYAM: ${selectedOrder.udyamNumber}`}
                              </p>
                            )}
                          </div>

                          <div>
                            <span className="block font-bold text-slate-800">
                              Email address:
                            </span>
                            <a
                              href={`mailto:${detailDraft.billing.email || selectedOrder.customerEmail}`}
                              className="text-[#795BCB] hover:underline break-all"
                            >
                              {detailDraft.billing.email ||
                                selectedOrder.customerEmail}
                            </a>
                          </div>

                          <div>
                            <span className="block font-bold text-slate-800">
                              Phone:
                            </span>
                            <a
                              href={`tel:+91${detailDraft.billing.phone}`}
                              className="text-[#795BCB] hover:underline"
                            >
                              +91 {detailDraft.billing.phone}
                            </a>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={detailDraft.billing.name}
                            onChange={(e) =>
                              setDetailDraft({
                                ...detailDraft,
                                billing: {
                                  ...detailDraft.billing,
                                  name: e.target.value,
                                },
                              })
                            }
                            placeholder="Billing Name"
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                          />
                          <input
                            type="text"
                            value={detailDraft.billing.addressLine}
                            onChange={(e) =>
                              setDetailDraft({
                                ...detailDraft,
                                billing: {
                                  ...detailDraft.billing,
                                  addressLine: e.target.value,
                                },
                              })
                            }
                            placeholder="Address"
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={detailDraft.billing.city}
                              onChange={(e) =>
                                setDetailDraft({
                                  ...detailDraft,
                                  billing: {
                                    ...detailDraft.billing,
                                    city: e.target.value,
                                  },
                                })
                              }
                              placeholder="City"
                              className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                            />
                            <input
                              type="text"
                              value={detailDraft.billing.pincode}
                              onChange={(e) =>
                                setDetailDraft({
                                  ...detailDraft,
                                  billing: {
                                    ...detailDraft.billing,
                                    pincode: e.target.value,
                                  },
                                })
                              }
                              placeholder="Pincode"
                              className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                            />
                          </div>
                          <input
                            type="text"
                            value={detailDraft.billing.state}
                            onChange={(e) =>
                              setDetailDraft({
                                ...detailDraft,
                                billing: {
                                  ...detailDraft.billing,
                                  state: e.target.value,
                                },
                              })
                            }
                            placeholder="State"
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                          />
                          <input
                            type="email"
                            value={detailDraft.billing.email || ""}
                            onChange={(e) =>
                              setDetailDraft({
                                ...detailDraft,
                                billing: {
                                  ...detailDraft.billing,
                                  email: e.target.value,
                                },
                              })
                            }
                            placeholder="Email"
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                          />
                          <input
                            type="text"
                            value={detailDraft.billing.phone}
                            onChange={(e) =>
                              setDetailDraft({
                                ...detailDraft,
                                billing: {
                                  ...detailDraft.billing,
                                  phone: e.target.value,
                                },
                              })
                            }
                            placeholder="Phone"
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => void submitOrderPatch()}
                            className="px-3 py-1.5 bg-[#795BCB] text-white font-bold rounded-lg text-[11px] cursor-pointer"
                          >
                            Save Billing
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Shipping */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="font-black text-slate-900 text-sm">
                          Shipping
                        </h3>
                        <button
                          type="button"
                          onClick={() => setEditingShipping((v) => !v)}
                          className="text-slate-400 hover:text-[#795BCB] p-1 cursor-pointer"
                          title="Edit shipping details"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {!editingShipping ? (
                        <div className="space-y-2 text-slate-700 leading-relaxed">
                          <div>
                            <p className="font-semibold text-slate-900">
                              {detailDraft.shipping.name}
                            </p>
                            <p>{detailDraft.shipping.addressLine}</p>
                            <p>
                              {detailDraft.shipping.city}{" "}
                              {detailDraft.shipping.pincode}
                            </p>
                            <p>{detailDraft.shipping.state}</p>
                          </div>

                          <div>
                            <span className="block font-bold text-slate-800">
                              Phone:
                            </span>
                            <a
                              href={`tel:+91${detailDraft.shipping.phone}`}
                              className="text-[#795BCB] hover:underline"
                            >
                              +91 {detailDraft.shipping.phone}
                            </a>
                          </div>

                          <div className="pt-2 border-t border-slate-100 space-y-1.5">
                            <span className="block text-[11px] font-bold text-slate-500">
                              Courier Partner &amp; Tracking (for WhatsApp):
                            </span>
                            <input
                              type="text"
                              value={detailDraft.courierPartner}
                              onChange={(e) =>
                                setDetailDraft({
                                  ...detailDraft,
                                  courierPartner: e.target.value,
                                })
                              }
                              placeholder="Courier (e.g. Delhivery / DTDC)"
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                            />
                            <input
                              type="text"
                              value={detailDraft.trackingId}
                              onChange={(e) =>
                                setDetailDraft({
                                  ...detailDraft,
                                  trackingId: e.target.value,
                                })
                              }
                              placeholder="AWB / Tracking ID"
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-xs"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={detailDraft.shipping.name}
                            onChange={(e) =>
                              setDetailDraft({
                                ...detailDraft,
                                shipping: {
                                  ...detailDraft.shipping,
                                  name: e.target.value,
                                },
                              })
                            }
                            placeholder="Recipient Name"
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                          />
                          <input
                            type="text"
                            value={detailDraft.shipping.addressLine}
                            onChange={(e) =>
                              setDetailDraft({
                                ...detailDraft,
                                shipping: {
                                  ...detailDraft.shipping,
                                  addressLine: e.target.value,
                                },
                              })
                            }
                            placeholder="Shipping Address"
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={detailDraft.shipping.city}
                              onChange={(e) =>
                                setDetailDraft({
                                  ...detailDraft,
                                  shipping: {
                                    ...detailDraft.shipping,
                                    city: e.target.value,
                                  },
                                })
                              }
                              placeholder="City"
                              className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                            />
                            <input
                              type="text"
                              value={detailDraft.shipping.pincode}
                              onChange={(e) =>
                                setDetailDraft({
                                  ...detailDraft,
                                  shipping: {
                                    ...detailDraft.shipping,
                                    pincode: e.target.value,
                                  },
                                })
                              }
                              placeholder="Pincode"
                              className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                            />
                          </div>
                          <input
                            type="text"
                            value={detailDraft.shipping.state}
                            onChange={(e) =>
                              setDetailDraft({
                                ...detailDraft,
                                shipping: {
                                  ...detailDraft.shipping,
                                  state: e.target.value,
                                },
                              })
                            }
                            placeholder="State"
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                          />
                          <input
                            type="text"
                            value={detailDraft.shipping.phone}
                            onChange={(e) =>
                              setDetailDraft({
                                ...detailDraft,
                                shipping: {
                                  ...detailDraft.shipping,
                                  phone: e.target.value,
                                },
                              })
                            }
                            placeholder="Phone"
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => void submitOrderPatch()}
                            className="px-3 py-1.5 bg-[#795BCB] text-white font-bold rounded-lg text-[11px] cursor-pointer"
                          >
                            Save Shipping
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* PDF Document / Invoice Data Card */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#795BCB]" />
                      <h3 className="text-sm font-black text-slate-900">
                        PDF document data
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingInvoice((v) => !v)}
                        className="text-slate-400 hover:text-[#795BCB] p-1 cursor-pointer"
                        title="Edit invoice data"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowInvoicePreview(true)}
                        className="text-xs font-bold text-[#795BCB] hover:underline cursor-pointer"
                      >
                        View more details
                      </button>
                    </div>
                  </div>

                  {!editingInvoice ? (
                    <div className="text-xs space-y-1.5 text-slate-700">
                      <p>
                        <strong>Invoice number:</strong>{" "}
                        <span className="font-mono">
                          {detailDraft.invoiceNumber}
                        </span>
                      </p>
                      <p>
                        <strong>Invoice date:</strong>{" "}
                        {formatIstDateTime(selectedOrder.createdAt)}
                      </p>
                      <p>
                        <strong>Notes (displayed in the invoice):</strong>{" "}
                        {detailDraft.invoiceNotes || (
                          <span className="text-slate-400">None</span>
                        )}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-bold text-slate-600 mb-1">
                            Invoice Number
                          </label>
                          <input
                            type="text"
                            value={detailDraft.invoiceNumber}
                            onChange={(e) =>
                              setDetailDraft({
                                ...detailDraft,
                                invoiceNumber: e.target.value,
                              })
                            }
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-600 mb-1">
                            Notes (displayed in the invoice)
                          </label>
                          <input
                            type="text"
                            value={detailDraft.invoiceNotes}
                            onChange={(e) =>
                              setDetailDraft({
                                ...detailDraft,
                                invoiceNotes: e.target.value,
                              })
                            }
                            placeholder="Optional invoice note"
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void submitOrderPatch()}
                        className="px-3.5 py-1.5 bg-[#795BCB] text-white font-bold rounded-lg text-[11px] cursor-pointer"
                      >
                        Save Invoice Info
                      </button>
                    </div>
                  )}
                </div>

                {/* Items & Shipping Breakdown Card */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                        <tr>
                          <th className="py-3 px-4">Item</th>
                          <th className="py-3 px-4 text-right">Price</th>
                          <th className="py-3 px-4 text-center">Qty</th>
                          <th className="py-3 px-4 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedOrder.items.map((item, idx) => (
                          <tr key={`${selectedOrder.orderNumber}-item-${idx}`}>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-3">
                                <img
                                  src={item.image || FALLBACK_IMAGE}
                                  alt={item.name}
                                  className="w-10 h-10 object-contain rounded-lg border border-slate-200 p-0.5 bg-white shrink-0"
                                />
                                <div>
                                  <p className="font-bold text-[#795BCB]">
                                    {item.name}
                                  </p>
                                  <p className="text-[11px] text-slate-400">
                                    {item.brand || "PureCuts"}
                                    {item.volumeSize
                                      ? ` • ${item.volumeSize}`
                                      : ""}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-slate-700">
                              {formatInr(item.price)}
                            </td>
                            <td className="py-3.5 px-4 text-center font-bold text-slate-800">
                              × {item.quantity}
                            </td>
                            <td className="py-3.5 px-4 text-right font-bold font-mono text-slate-900">
                              {formatInr(item.price * item.quantity)}
                            </td>
                          </tr>
                        ))}

                        {/* Shipping Charge Row */}
                        <tr className="bg-slate-50/50">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5 text-slate-700">
                              <Truck className="w-4 h-4 text-slate-400" />
                              <div>
                                <p className="font-semibold">Shipping Charge</p>
                                <p className="text-[11px] text-slate-400">
                                  Items:{" "}
                                  {selectedOrder.items
                                    .map((i) => `${i.name} × ${i.quantity}`)
                                    .join(", ")}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4" />
                          <td className="py-3 px-4" />
                          <td className="py-3 px-4 text-right font-mono font-semibold text-slate-800">
                            {selectedOrder.deliveryFee === 0
                              ? "FREE"
                              : formatInr(selectedOrder.deliveryFee)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Subtotal / Shipping / Total */}
                  <div className="p-5 bg-slate-50/70 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {detailDraft.paymentStatus !== "REFUNDED" && (
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              window.confirm(
                                `Mark Order #${selectedOrder.orderNumber} as REFUNDED?`,
                              )
                            ) {
                              void submitOrderPatch({
                                paymentStatus: "REFUNDED",
                                orderStatus: "REFUNDED",
                              });
                            }
                          }}
                          className="px-3.5 py-2 border border-slate-300 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 rounded-lg text-xs font-bold text-slate-700 transition cursor-pointer"
                        >
                          Mark Refunded
                        </button>
                      )}
                      {selectedOrder.payuMihpayId && (
                        <span className="text-[11px] text-slate-500">
                          PayU ID: <strong>{selectedOrder.payuMihpayId}</strong>
                        </span>
                      )}
                    </div>

                    <div className="w-full sm:w-64 space-y-1.5 text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>Items Subtotal:</span>
                        <strong className="font-mono text-slate-900">
                          {formatInr(selectedOrder.subtotal)}
                        </strong>
                      </div>
                      {selectedOrder.discount > 0 && (
                        <div className="flex justify-between text-emerald-700">
                          <span>
                            Discount ({selectedOrder.couponCode || "PROMO"}):
                          </span>
                          <strong className="font-mono">
                            -{formatInr(selectedOrder.discount)}
                          </strong>
                        </div>
                      )}
                      <div className="flex justify-between text-slate-600">
                        <span>Shipping:</span>
                        <strong className="font-mono text-slate-900">
                          {selectedOrder.deliveryFee === 0
                            ? "₹0"
                            : formatInr(selectedOrder.deliveryFee)}
                        </strong>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-slate-300 text-sm font-black text-slate-950">
                        <span>Order Total:</span>
                        <span className="font-mono">
                          {formatInr(selectedOrder.totalAmount)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT SIDEBAR (4 cols) */}
              <div className="lg:col-span-4 space-y-5">
                {/* Order Actions */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3 text-xs">
                  <h3 className="font-black text-slate-900 text-sm border-b border-slate-100 pb-2.5">
                    Order actions
                  </h3>

                  <div className="flex gap-2">
                    <select
                      value={orderAction}
                      onChange={(e) =>
                        setOrderAction(
                          e.target.value as
                            | "update"
                            | "send_email"
                            | "whatsapp",
                        )
                      }
                      className="flex-1 px-2.5 py-2 border border-slate-300 rounded-xl bg-white text-xs font-medium"
                    >
                      <option value="update">
                        Save &amp; update order details
                      </option>
                      <option value="send_email">
                        Email order details to customer
                      </option>
                      <option value="whatsapp">
                        Save &amp; send tracking on WhatsApp
                      </option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    {selectedOrder.customerPhone ? (
                      <a
                        href={`https://wa.me/91${selectedOrder.customerPhone}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-700 hover:underline font-bold flex items-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Chat on WhatsApp</span>
                      </a>
                    ) : (
                      <span />
                    )}

                    <button
                      type="button"
                      onClick={() => void handleOrderActionSubmit()}
                      disabled={savingDetail}
                      className="px-4 py-2 bg-[#795BCB] hover:bg-[#6246B0] text-white font-bold rounded-xl transition disabled:opacity-50 cursor-pointer"
                    >
                      {savingDetail ? "Updating..." : "Update"}
                    </button>
                  </div>
                </div>

                {/* Order Attribution */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3 text-xs">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
                    <MonitorSmartphone className="w-4 h-4 text-[#795BCB]" />
                    <h3 className="font-black text-slate-900 text-sm">
                      Order attribution
                    </h3>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <span className="block text-[11px] font-bold text-slate-500">
                        Origin
                      </span>
                      <p className="font-semibold text-slate-900 break-all">
                        {selectedOrder.origin || "Direct"}
                      </p>
                    </div>
                    <div>
                      <span className="block text-[11px] font-bold text-slate-500">
                        Device type
                      </span>
                      <p className="font-semibold text-slate-900">
                        {selectedOrder.deviceType || "Desktop"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Customer History */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3 text-xs">
                  <h3 className="font-black text-slate-900 text-sm border-b border-slate-100 pb-2.5">
                    Customer history
                  </h3>
                  <div className="space-y-2.5">
                    <div>
                      <span className="block text-[11px] font-bold text-slate-500">
                        Total orders
                      </span>
                      <p className="text-sm font-black text-slate-900">
                        {selectedOrder.customerHistory.totalOrders}
                      </p>
                    </div>
                    <div>
                      <span className="block text-[11px] font-bold text-slate-500">
                        Total revenue
                      </span>
                      <p className="text-sm font-black text-slate-900">
                        {formatInr(selectedOrder.customerHistory.totalRevenue)}
                      </p>
                    </div>
                    <div>
                      <span className="block text-[11px] font-bold text-slate-500">
                        Average order value
                      </span>
                      <p className="text-sm font-black text-slate-900">
                        {formatInr(
                          selectedOrder.customerHistory.averageOrderValue,
                        )}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Order Notes */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3 text-xs">
                  <h3 className="font-black text-slate-900 text-sm border-b border-slate-100 pb-2.5">
                    Order notes
                  </h3>

                  <div className="max-h-56 overflow-y-auto space-y-2.5 pr-1">
                    {selectedOrder.orderNotes.length === 0 ? (
                      <p className="text-slate-400">No order notes yet.</p>
                    ) : (
                      selectedOrder.orderNotes.map((n) => (
                        <div key={n.id} className="space-y-1">
                          <div
                            className={`p-2.5 rounded-xl text-xs ${
                              n.type === "customer"
                                ? "bg-purple-50 text-purple-950 border border-purple-100"
                                : n.type === "private"
                                  ? "bg-amber-50 text-amber-950 border border-amber-100"
                                  : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {n.note}
                          </div>
                          <p className="text-[10px] text-slate-400 px-1">
                            {formatIstDateTime(n.createdAt)} · by {n.by} (
                            {n.type})
                          </p>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <label className="block font-bold text-slate-700">
                      Add note
                    </label>
                    <textarea
                      rows={2}
                      value={newNoteText}
                      onChange={(e) => setNewNoteText(e.target.value)}
                      placeholder="Write a note about courier, payment, or customer..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:border-[#795BCB]"
                    />
                    <div className="flex items-center gap-2">
                      <select
                        value={newNoteType}
                        onChange={(e) =>
                          setNewNoteType(
                            e.target.value as "private" | "customer",
                          )
                        }
                        className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-xl bg-white"
                      >
                        <option value="private">Private note</option>
                        <option value="customer">Note to customer</option>
                      </select>
                      <button
                        type="button"
                        disabled={!newNoteText.trim() || savingDetail}
                        onClick={() =>
                          void submitOrderPatch({
                            newNote: { note: newNoteText, type: newNoteType },
                          })
                        }
                        className="px-4 py-1.5 bg-slate-900 hover:bg-black text-white font-bold rounded-xl disabled:opacity-40 cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: GST & UDYAM VERIFICATION QUEUE */}
        {activeTab === "verifications" && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search GSTIN, UDYAM, salon name, or phone..."
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#795BCB]"
                />
              </div>
            </div>

            <div className="bg-purple-50 border border-purple-200 rounded-2xl p-4 text-xs text-purple-950 flex flex-wrap items-center justify-between gap-3">
              <div>
                <strong>Free Math + Admin Review Mode Active:</strong> Requests
                shown here already passed your GSTIN checksum / UDYAM state
                check. Once total requests grow high (e.g.{" "}
                {stats?.kycRecommendationThreshold || 100}+), you can plug a
                live KYC API key into <code>/api/verify-business</code>.
              </div>
              <div className="flex gap-2">
                <a
                  href="https://services.gst.gov.in/services/searchtp"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-white border border-purple-300 rounded-lg font-bold text-[#795BCB] hover:bg-purple-100 transition"
                >
                  Open GST Portal ↗
                </a>
                <a
                  href="https://udyamregistration.gov.in/Udyam_Verify.aspx"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-white border border-purple-300 rounded-lg font-bold text-[#795BCB] hover:bg-purple-100 transition"
                >
                  Open UDYAM Portal ↗
                </a>
              </div>
            </div>

            {filteredVerifications.length === 0 ? (
              <div className="bg-white rounded-2xl p-10 text-center border border-slate-200 text-xs text-slate-500">
                No business verification requests logged yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredVerifications.map((item) => {
                  const isApproved = item.verificationStatus === "admin_verified";
                  const isRejected = item.verificationStatus === "rejected";

                  return (
                    <div
                      key={item.id}
                      className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            {item.type} • {item.source}
                          </span>
                          <h3 className="text-sm font-black text-slate-900 mt-0.5">
                            {item.salonName || "Salon Name Not Entered"}
                          </h3>
                        </div>

                        <span
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 ${
                            isApproved
                              ? "bg-emerald-100 text-emerald-800"
                              : isRejected
                                ? "bg-rose-100 text-rose-800"
                                : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {isApproved ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : isRejected ? (
                            <XCircle className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {item.verificationStatus.replace(/_/g, " ")}
                          </span>
                        </span>
                      </div>

                      <div className="bg-slate-50 rounded-xl p-3 text-xs space-y-1">
                        {item.gstNumber && (
                          <p>
                            GSTIN:{" "}
                            <strong className="font-mono text-slate-900">
                              {item.gstNumber}
                            </strong>{" "}
                            <span className="text-slate-500">
                              ({item.gstState} · {item.gstEntityType})
                            </span>
                          </p>
                        )}
                        {item.udyamNumber && (
                          <p>
                            UDYAM:{" "}
                            <strong className="font-mono text-slate-900">
                              {item.udyamNumber}
                            </strong>{" "}
                            <span className="text-slate-500">
                              ({item.udyamState})
                            </span>
                          </p>
                        )}
                        {item.phone && (
                          <p className="text-slate-600">
                            Phone: +91 {item.phone}
                          </p>
                        )}
                        <p className="text-[11px] text-slate-400">
                          Updated:{" "}
                          {formatIstDateTime(item.updatedAt || item.createdAt)}
                        </p>
                        {item.reviewedBy && <p className="text-[11px] text-slate-600">Reviewed by {item.reviewedBy}{item.reviewedAt ? ` on ${formatIstDateTime(item.reviewedAt)}` : ""}</p>}
                        {isApproved && item.accountMatched === false && <p className="text-xs font-bold text-amber-700">Approved request; no customer account matched. Check the phone number and try again.</p>}
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            void handleReviewVerification(item.id, "approve")
                          }
                          disabled={reviewingDocId === item.id || (isApproved && item.accountMatched !== false)}
                          className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition disabled:opacity-50 cursor-pointer"
                        >
                          {reviewingDocId === item.id ? "Saving..." : isApproved && item.accountMatched === false ? "Retry account update" : isApproved ? "Salon approved" : "Approve Salon"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleReviewVerification(item.id, "reject")
                          }
                          disabled={reviewingDocId === item.id}
                          className="py-2 px-4 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-xl border border-rose-200 transition disabled:opacity-50 cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: WEBSITE CUSTOMERS */}
        {activeTab === "customers" && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search customers by name, email, phone, or salon..."
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#795BCB]"
                />
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
                    <tr>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Contact</th>
                      <th className="py-3 px-4">Account Type</th>
                      <th className="py-3 px-4">Salon / GST / UDYAM</th>
                      <th className="py-3 px-4">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredUsers.map((u) => (
                      <tr key={u.uid} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">
                            {u.name || "—"}
                          </p>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {u.uid}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          <p>{u.email}</p>
                          <p className="text-slate-500">+91 {u.phone}</p>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                              u.isVerified || u.accountType === "salon_owner"
                                ? "bg-purple-100 text-[#795BCB]"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {u.isVerified
                              ? "Verified Salon"
                              : u.accountType.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          <p className="font-semibold text-slate-800">
                            {u.salonName || "—"}
                          </p>
                          {u.gstin && (
                            <p className="font-mono text-[11px]">
                              GST: {u.gstin}
                            </p>
                          )}
                          {u.udyamNumber && (
                            <p className="font-mono text-[11px]">
                              UDYAM: {u.udyamNumber}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                          {formatIstDateTime(u.createdAt)}
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery(u.phone || u.email);
                              setActiveTab("orders");
                            }}
                            className="block text-[11px] font-bold text-[#795BCB] hover:underline mt-0.5 cursor-pointer"
                          >
                            View Orders →
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: PRODUCTS */}
        {activeTab === "products" && (
          <ProductsTabPanel
            products={catalogProducts}
            onReload={loadCatalogData}
            notify={notify}
          />
        )}

        {/* TAB 5: COUPONS */}
        {activeTab === "coupons" && (
          <CouponsTabPanel
            coupons={catalogCoupons}
            onReload={loadCatalogData}
            notify={notify}
          />
        )}

        {/* TAB 6: BANNERS */}
        {activeTab === "banners" && (
          <BannersTabPanel
            banners={catalogBanners}
            onReload={loadCatalogData}
            notify={notify}
          />
        )}

        {/* TAB 7: REVIEWS */}
        {activeTab === "reviews" && (
          <ReviewsTabPanel
            reviews={catalogReviews}
            onReload={loadCatalogData}
            notify={notify}
          />
        )}

        {/* TAB 8: ACTIVITY LOGS */}
        {activeTab === "activity" && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
                  <tr>
                    <th className="py-3 px-4">Event</th>
                    <th className="py-3 px-4">User / Phone</th>
                    <th className="py-3 px-4">Order #</th>
                    <th className="py-3 px-4">Details</th>
                    <th className="py-3 px-4">Time (IST)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {trackingLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-bold text-[#795BCB]">
                        {log.eventType}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {log.phone ? `+91 ${log.phone}` : log.email || "—"}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-800">
                        {log.orderNumber || "—"}
                      </td>
                      <td className="py-3 px-4 text-slate-500 max-w-xs truncate">
                        {Object.keys(log.metadata || {}).length > 0
                          ? JSON.stringify(log.metadata)
                          : "—"}
                      </td>
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                        {formatIstDateTime(log.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
      </div>

      {/* PRINTABLE TAX INVOICE MODAL */}
      {showInvoicePreview && selectedOrder && detailDraft && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-3xl rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-6 max-h-[90vh] overflow-y-auto print:border-none print:shadow-none">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 print:hidden">
              <span className="text-xs font-black uppercase text-[#795BCB] tracking-wider">
                PureCuts Tax Invoice ({detailDraft.invoiceNumber})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-1.5 bg-purple-50 hover:bg-purple-100 text-[#795BCB] font-bold rounded-xl text-xs border border-purple-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowInvoicePreview(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="space-y-5 text-xs text-slate-700">
              <div className="flex justify-between items-start pb-4 border-b border-slate-200">
                <div>
                  <h2 className="text-2xl font-black text-slate-900">
                    PureCuts
                  </h2>
                  <p className="text-slate-500">
                    EUREKA Building, Domkhel Road, Wagholi, Pune - 412207
                  </p>
                </div>
                <div className="text-right space-y-0.5">
                  <strong className="text-base font-black text-slate-900 block">
                    {detailDraft.invoiceNumber}
                  </strong>
                  <p>Order #{selectedOrder.orderNumber}</p>
                  <p>Date: {formatIstDateTime(selectedOrder.createdAt)}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-2xl">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Billed To
                  </span>
                  <strong className="text-slate-900 block">
                    {detailDraft.billing.name}
                  </strong>
                  {detailDraft.billing.salonName && (
                    <p className="text-[#795BCB] font-semibold">
                      {detailDraft.billing.salonName}
                    </p>
                  )}
                  <p>
                    {detailDraft.billing.addressLine}, {detailDraft.billing.city} -{" "}
                    {detailDraft.billing.pincode}
                  </p>
                  <p>+91 {detailDraft.billing.phone}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Shipped To
                  </span>
                  <strong className="text-slate-900 block">
                    {detailDraft.shipping.name}
                  </strong>
                  <p>
                    {detailDraft.shipping.addressLine},{" "}
                    {detailDraft.shipping.city} - {detailDraft.shipping.pincode}
                  </p>
                  <p>+91 {detailDraft.shipping.phone}</p>
                  {selectedOrder.gstNumber && (
                    <p className="font-mono mt-1">
                      GSTIN: <strong>{selectedOrder.gstNumber}</strong>
                    </p>
                  )}
                </div>
              </div>

              <table className="w-full text-left border border-slate-200 rounded-xl overflow-hidden">
                <thead className="bg-slate-100 font-bold">
                  <tr>
                    <th className="p-2.5">Item</th>
                    <th className="p-2.5 text-center">Qty</th>
                    <th className="p-2.5 text-right">Price</th>
                    <th className="p-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedOrder.items.map((i, idx) => (
                    <tr key={idx}>
                      <td className="p-2.5 font-semibold">{i.name}</td>
                      <td className="p-2.5 text-center">{i.quantity}</td>
                      <td className="p-2.5 text-right font-mono">
                        {formatInr(i.price)}
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold">
                        {formatInr(i.price * i.quantity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex justify-between items-end pt-2">
                <div className="max-w-sm text-slate-500">
                  {detailDraft.invoiceNotes && (
                    <p>
                      <strong>Invoice Note:</strong> {detailDraft.invoiceNotes}
                    </p>
                  )}
                </div>
                <div className="w-56 space-y-1">
                  <div className="flex justify-between">
                    <span>Subtotal:</span>
                    <span className="font-mono">
                      {formatInr(selectedOrder.subtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Shipping:</span>
                    <span className="font-mono">
                      {selectedOrder.deliveryFee === 0
                        ? "FREE"
                        : formatInr(selectedOrder.deliveryFee)}
                    </span>
                  </div>
                  <div className="flex justify-between font-black text-sm border-t border-slate-200 pt-1">
                    <span>Order Total:</span>
                    <span className="font-mono text-[#795BCB]">
                      {formatInr(selectedOrder.totalAmount)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
