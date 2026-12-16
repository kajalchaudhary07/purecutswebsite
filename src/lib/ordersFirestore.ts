import "server-only";

import { getAdminDb } from "./firebaseAdmin";
import { validateGstinMath, validateUdyamRules } from "./businessVerification";
import { normalizePhone, recordWebTrackingEvent } from "./webUsers";
import { deliveryCharge } from "./delivery";
import { getDeliveryRates } from "./deliverySettings";

export type OrderCustomerType = "SALON_OWNER" | "LOCAL_CUSTOMER";
export type PaymentMethod = "COD" | "UPI" | "CARD";

export interface OrderItemInput {
  productId: number | string;
  name: string;
  brand?: string;
  price: number;
  quantity: number;
  image?: string;
  volumeSize?: string;
  variantName?: string | null;
}

export interface OrderAddressBlock {
  name: string;
  salonName?: string | null;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  email?: string;
  phone: string;
}

export interface OrderNoteItem {
  id: string;
  note: string;
  type: "private" | "customer" | "system";
  by: string;
  createdAt: string;
}

export interface OrderInput {
  customerType?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  salonName?: string;
  gstNumber?: string;
  udyamNumber?: string;
  addressLine?: string;
  city?: string;
  state?: string;
  pincode?: string;
  subtotal?: number;
  discount?: number;
  couponCode?: string | null;
  deliveryFee?: number;
  totalAmount?: number;
  paymentMethod?: string;
  origin?: string;
  deviceType?: string;
  items?: OrderItemInput[];
}

export interface StoredOrder {
  id: string;
  orderNumber: string;
  trackingId: string;
  payuTxnId: string | null;
  customerType: OrderCustomerType;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  salonName: string | null;
  gstNumber: string | null;
  udyamNumber: string | null;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  subtotal: number;
  discount: number;
  couponCode: string | null;
  deliveryFee: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: "PENDING" | "PAID" | "FAILED" | "REFUNDED";
  orderStatus: string;
  items: Array<{
    productId: number | string;
    name: string;
    brand: string;
    price: number;
    quantity: number;
    image: string;
    volumeSize: string;
    variantName: string | null;
  }>;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export class OrderValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrderValidationError";
  }
}

const ORDERS_COLLECTION = "web_orders";

function generateOrderNumber() {
  return `PCW-${Date.now().toString().slice(-6)}-${Math.floor(
    100 + Math.random() * 900,
  )}`;
}

function generateInvoiceNumber() {
  return `PC${Date.now().toString().slice(-7)}`;
}

function generatePayuTxnId() {
  return `PC${Date.now()}${Math.floor(1000 + Math.random() * 9000)}`;
}

function normalizeCurrency(value: unknown): number {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount) : 0;
}

function sanitizeItems(items: OrderInput["items"]) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new OrderValidationError("Your cart is empty.");
  }

  return items.map((item) => {
    const name = String(item?.name ?? "").trim();
    const price = normalizeCurrency(item?.price);
    const quantity = Math.round(Number(item?.quantity));

    if (!name) {
      throw new OrderValidationError("An order item is missing its name.");
    }
    if (!Number.isFinite(price) || price < 0) {
      throw new OrderValidationError("An order item has an invalid price.");
    }
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 100) {
      throw new OrderValidationError("An order item has an invalid quantity.");
    }

    return {
      productId: item.productId,
      name,
      brand: String(item.brand ?? "PureCuts").trim() || "PureCuts",
      price,
      quantity,
      image: String(item.image ?? "").trim(),
      volumeSize: String(item.volumeSize ?? "").trim(),
      variantName: item.variantName ? String(item.variantName) : null,
    };
  });
}

function normalizePaymentMethod(value: unknown): PaymentMethod {
  if (value === "UPI" || value === "CARD") return value;
  return "COD";
}

function mapOrder(id: string, data: Record<string, unknown>): StoredOrder {
  return {
    ...data,
    id,
    orderNumber: String(data.orderNumber ?? id),
    trackingId: String(data.trackingId ?? ""),
    payuTxnId: data.payuTxnId ? String(data.payuTxnId) : null,
    customerType:
      data.customerType === "SALON_OWNER" ? "SALON_OWNER" : "LOCAL_CUSTOMER",
    customerName: String(data.customerName ?? ""),
    customerEmail: String(data.customerEmail ?? ""),
    customerPhone: normalizePhone(data.customerPhone),
    salonName: (data.salonName as string | null) ?? null,
    gstNumber: (data.gstNumber as string | null) ?? null,
    udyamNumber: (data.udyamNumber as string | null) ?? null,
    addressLine: String(data.addressLine ?? ""),
    city: String(data.city ?? ""),
    state: String(data.state ?? ""),
    pincode: String(data.pincode ?? ""),
    subtotal: normalizeCurrency(data.subtotal),
    discount: normalizeCurrency(data.discount),
    couponCode: (data.couponCode as string | null) ?? null,
    deliveryFee: normalizeCurrency(data.deliveryFee),
    totalAmount: normalizeCurrency(data.totalAmount),
    paymentMethod: normalizePaymentMethod(data.paymentMethod),
    paymentStatus:
      data.paymentStatus === "PAID" ||
      data.paymentStatus === "FAILED" ||
      data.paymentStatus === "REFUNDED"
        ? data.paymentStatus
        : "PENDING",
    orderStatus: String(data.orderStatus ?? "CONFIRMED"),
    items: Array.isArray(data.items)
      ? (data.items as StoredOrder["items"])
      : [],
    createdAt:
      typeof data.createdAt === "string"
        ? data.createdAt
        : new Date().toISOString(),
    updatedAt:
      typeof data.updatedAt === "string"
        ? data.updatedAt
        : new Date().toISOString(),
  };
}

export async function createOrder(
  input: OrderInput,
  options?: {
    paymentMethod?: PaymentMethod;
    payu?: boolean;
    customerIp?: string;
    deviceType?: string;
    origin?: string;
  },
): Promise<StoredOrder> {
  const db = getAdminDb();

  const items = sanitizeItems(input.items);
  const subtotal = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );

  const requestedDiscount = normalizeCurrency(input.discount);
  const discount = Math.max(0, Math.min(requestedDiscount, subtotal));
  const deliveryFee = deliveryCharge(String(input.pincode ?? ""), await getDeliveryRates());
  const totalAmount = Math.max(0, subtotal - discount + deliveryFee);

  if (
    input.totalAmount !== undefined &&
    Math.abs(normalizeCurrency(input.totalAmount) - totalAmount) > 1
  ) {
    throw new OrderValidationError(
      "Your cart total changed. Please refresh the page and try again.",
    );
  }

  const customerPhone = normalizePhone(input.customerPhone);
  if (customerPhone.length !== 10) {
    throw new OrderValidationError("A valid 10-digit mobile number is required.");
  }

  const customerName = String(input.customerName ?? "").trim();
  if (!customerName) {
    throw new OrderValidationError("Customer name is required.");
  }

  const addressLine = String(input.addressLine ?? "").trim();
  if (!addressLine) {
    throw new OrderValidationError("Delivery address is required.");
  }

  const pincode = String(input.pincode ?? "")
    .replace(/\D/g, "")
    .slice(0, 6);
  if (pincode.length !== 6) {
    throw new OrderValidationError("A valid 6-digit pincode is required.");
  }

  const customerType: OrderCustomerType =
    input.customerType === "SALON_OWNER" ? "SALON_OWNER" : "LOCAL_CUSTOMER";

  const gstNumber = String(input.gstNumber ?? "")
    .trim()
    .toUpperCase();
  const udyamNumber = String(input.udyamNumber ?? "")
    .trim()
    .toUpperCase();

  if (customerType === "SALON_OWNER") {
    if (!gstNumber && !udyamNumber) {
      throw new OrderValidationError(
        "Salon owners must provide either a GSTIN or UDYAM number.",
      );
    }

    if (gstNumber) {
      const gstCheck = validateGstinMath(gstNumber);
      if (!gstCheck.valid) {
        throw new OrderValidationError(
          gstCheck.error || "Invalid GSTIN number.",
        );
      }
    }

    if (udyamNumber) {
      const udyamCheck = validateUdyamRules(udyamNumber);
      if (!udyamCheck.valid) {
        throw new OrderValidationError(
          udyamCheck.error || "Invalid UDYAM number.",
        );
      }
    }
  }

  const paymentMethod =
    options?.paymentMethod ?? normalizePaymentMethod(input.paymentMethod);
  const now = new Date().toISOString();

  let orderNumber = generateOrderNumber();
  let orderRef = db.collection(ORDERS_COLLECTION).doc(orderNumber);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const existing = await orderRef.get();
    if (!existing.exists) break;
    orderNumber = generateOrderNumber();
    orderRef = db.collection(ORDERS_COLLECTION).doc(orderNumber);
  }

  const cleanCity = String(input.city ?? "").trim() || "Pune";
  const cleanState = String(input.state ?? "").trim() || "Maharashtra";
  const cleanEmail =
    String(input.customerEmail ?? "").trim() ||
    `${customerPhone}@customer.purecuts.in`;
  const cleanSalonName =
    customerType === "SALON_OWNER"
      ? String(input.salonName ?? "").trim() || null
      : null;

  const defaultBilling: OrderAddressBlock = {
    name: customerName,
    salonName: cleanSalonName,
    addressLine,
    city: cleanCity,
    state: cleanState,
    pincode,
    email: cleanEmail,
    phone: customerPhone,
  };

  const defaultShipping: OrderAddressBlock = {
    name: customerName,
    salonName: cleanSalonName,
    addressLine,
    city: cleanCity,
    state: cleanState,
    pincode,
    phone: customerPhone,
  };

  const initialStatus = options?.payu ? "PAYMENT_PENDING" : "CONFIRMED";
  const order: StoredOrder = {
    id: orderNumber,
    orderNumber,
    invoiceNumber: generateInvoiceNumber(),
    invoiceNotes: "",
    trackingId: "",
    courierPartner: "",
    payuTxnId: options?.payu ? generatePayuTxnId() : null,
    source: "website",
    customerIp: options?.customerIp || "",
    deviceType: options?.deviceType || input.deviceType || "Desktop",
    origin: options?.origin || input.origin || "Direct",
    customerType,
    customerName,
    customerEmail: cleanEmail,
    customerPhone,
    salonName: cleanSalonName,
    gstNumber: customerType === "SALON_OWNER" ? gstNumber || null : null,
    udyamNumber: customerType === "SALON_OWNER" ? udyamNumber || null : null,
    addressLine,
    city: cleanCity,
    state: cleanState,
    pincode,
    billing: defaultBilling,
    shipping: defaultShipping,
    subtotal,
    discount,
    couponCode: input.couponCode ? String(input.couponCode) : null,
    deliveryFee,
    totalAmount,
    paymentMethod,
    paymentStatus: "PENDING",
    orderStatus: initialStatus,
    trackingHistory: [
      {
        status: initialStatus,
        label: options?.payu
          ? "Order initiated, waiting for online payment"
          : "Order confirmed on PureCuts website",
        timestamp: now,
      },
    ],
    orderNotes: [
      {
        id: `note-${Date.now()}`,
        note: options?.payu
          ? `Order created via PayU (${paymentMethod}), awaiting payment confirmation.`
          : "Order placed via Cash on Delivery.",
        type: "system",
        by: "System",
        createdAt: now,
      },
    ],
    items,
    createdAt: now,
    updatedAt: now,
  };

  await orderRef.set(order);
  await recordWebTrackingEvent({
    eventType: "order_created",
    email: order.customerEmail,
    phone: order.customerPhone,
    orderNumber: order.orderNumber,
    trackingId: order.trackingId,
    metadata: {
      totalAmount: order.totalAmount,
      paymentMethod: order.paymentMethod,
      customerType: order.customerType,
    },
  });
  return order;
}

export async function getOrderByNumber(
  orderNumber: string,
): Promise<StoredOrder | null> {
  const clean = String(orderNumber ?? "").trim();
  if (!clean) return null;
  const snap = await getAdminDb()
    .collection(ORDERS_COLLECTION)
    .doc(clean)
    .get();
  if (!snap.exists) return null;
  return mapOrder(snap.id, snap.data() ?? {});
}

export async function getOrderByTrackingId(
  trackingId: string,
): Promise<StoredOrder | null> {
  const clean = String(trackingId ?? "").trim();
  if (!clean) return null;
  const snap = await getAdminDb()
    .collection(ORDERS_COLLECTION)
    .where("trackingId", "==", clean)
    .limit(1)
    .get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return mapOrder(doc.id, doc.data());
}

export async function getOrderByPayuTxnId(
  txnId: string,
): Promise<StoredOrder | null> {
  const clean = String(txnId ?? "").trim();
  if (!clean) return null;
  const snap = await getAdminDb()
    .collection(ORDERS_COLLECTION)
    .where("payuTxnId", "==", clean)
    .limit(1)
    .get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return mapOrder(doc.id, doc.data());
}

export async function getOrdersByPhone(
  customerPhone: string,
): Promise<StoredOrder[]> {
  const cleanPhone = normalizePhone(customerPhone);
  if (cleanPhone.length !== 10) return [];

  const snap = await getAdminDb()
    .collection(ORDERS_COLLECTION)
    .where("customerPhone", "==", cleanPhone)
    .limit(100)
    .get();

  return snap.docs
    .map((doc) => mapOrder(doc.id, doc.data()))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function updateOrderPayment(
  orderNumber: string,
  patch: Record<string, unknown>,
): Promise<void> {
  const clean = String(orderNumber ?? "").trim();
  if (!clean) return;
  const now = new Date().toISOString();
  await getAdminDb()
    .collection(ORDERS_COLLECTION)
    .doc(clean)
    .set({ ...patch, updatedAt: now }, { merge: true });
  await recordWebTrackingEvent({
    eventType: "payment_updated",
    orderNumber: clean,
    metadata: {
      paymentStatus: patch.paymentStatus ?? null,
      orderStatus: patch.orderStatus ?? null,
    },
  });
}
