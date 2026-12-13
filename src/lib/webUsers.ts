import "server-only";

import {
  createHash,
  randomBytes,
  randomInt,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import pincodes from "@/data/pincodes.json";
import { getAdminDb } from "./firebaseAdmin";
import { sendVerificationOtpEmail } from "./emailOtp";

export const WEB_USERS_COLLECTION = "web_users";
export const WEB_EMAIL_OTPS_COLLECTION = "web_email_otps";
export const WEB_TRACKING_COLLECTION = "web_tracking";

export type AccountType = "salon_owner" | "local_customer";
export type CustomerRegion = "pune" | "outside-pune";

export interface WebUser {
  id: string;
  uid: string;
  name: string;
  email: string;
  phone: string;
  emailVerified: boolean;
  source: "website";
  accountType: AccountType;
  salonName: string;
  gstNumber: string;
  udyamNumber: string;
  addressLine: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  region: CustomerRegion;
  salonMember: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string;
}

export class WebAuthError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "WebAuthError";
    this.status = status;
  }
}

type PincodeEntry = {
  district?: string;
  state?: string;
  city?: string;
};

export function normalizePhone(value: unknown): string {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function normalizeEmail(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

export function lookupPincode(pincode: string): PincodeEntry | null {
  const clean = String(pincode ?? "").replace(/\D/g, "").slice(0, 6);
  if (clean.length !== 6) return null;
  return (pincodes as Record<string, PincodeEntry>)[clean] ?? null;
}

export function regionForPincode(
  pincode: string,
  city?: string,
): CustomerRegion {
  const entry = lookupPincode(pincode);
  const isPune =
    (entry?.district?.toUpperCase() === "PUNE" &&
      entry?.state?.toUpperCase() === "MAHARASHTRA") ||
    String(city ?? "").toUpperCase().includes("PUNE") ||
    String(pincode ?? "").startsWith("411");

  return isPune ? "pune" : "outside-pune";
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = String(storedHash || "").split(":");
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const computed = scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, "hex");
  return (
    computed.length === original.length && timingSafeEqual(computed, original)
  );
}

function hashOtp(email: string, otp: string): string {
  return createHash("sha256")
    .update(`purecuts-otp:${email}:${otp}`)
    .digest("hex");
}

function otpDocId(email: string): string {
  return createHash("sha256").update(email).digest("hex");
}

function mapWebUser(id: string, data: Record<string, unknown>): WebUser {
  const phone = normalizePhone(data.phone);
  const pincode = String(data.pincode ?? "").replace(/\D/g, "").slice(0, 6);
  const accountType: AccountType =
    data.accountType === "salon_owner" ? "salon_owner" : "local_customer";
  const addressLine = String(data.addressLine ?? data.address ?? "");
  const city = String(data.city ?? "");
  const createdAt =
    typeof data.createdAt === "string"
      ? data.createdAt
      : new Date().toISOString();

  return {
    id,
    uid: typeof data.uid === "string" && data.uid ? data.uid : id,
    name: String(data.name ?? "PureCuts Customer"),
    email: normalizeEmail(data.email),
    phone,
    emailVerified: Boolean(data.emailVerified ?? true),
    source: "website",
    accountType,
    salonName: String(data.salonName ?? ""),
    gstNumber: String(data.gstNumber ?? ""),
    udyamNumber: String(data.udyamNumber ?? ""),
    addressLine,
    address: addressLine,
    city,
    state: String(data.state ?? "Maharashtra"),
    pincode,
    region:
      data.region === "pune" || data.region === "outside-pune"
        ? data.region
        : regionForPincode(pincode, city),
    salonMember: accountType === "salon_owner",
    createdAt,
    updatedAt:
      typeof data.updatedAt === "string" ? data.updatedAt : createdAt,
    lastLoginAt:
      typeof data.lastLoginAt === "string" ? data.lastLoginAt : createdAt,
  };
}

export async function recordWebTrackingEvent(input: {
  eventType:
    | "signup_otp_sent"
    | "signup_completed"
    | "login_success"
    | "order_created"
    | "payment_updated"
    | "profile_updated";
  userId?: string | null;
  email?: string | null;
  phone?: string | null;
  orderNumber?: string | null;
  trackingId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  try {
    const db = getAdminDb();
    await db.collection(WEB_TRACKING_COLLECTION).add({
      channel: "website",
      eventType: input.eventType,
      userId: input.userId || null,
      email: input.email || null,
      phone: input.phone || null,
      orderNumber: input.orderNumber || null,
      trackingId: input.trackingId || null,
      metadata: input.metadata || {},
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("[web_tracking] Failed to record event:", err);
  }
}

export async function getWebUserByUid(uid: string): Promise<WebUser | null> {
  if (!uid) return null;
  const snap = await getAdminDb().collection(WEB_USERS_COLLECTION).doc(uid).get();
  if (!snap.exists) return null;
  return mapWebUser(snap.id, snap.data() ?? {});
}

export async function getWebUserByEmail(
  email: string,
): Promise<{ user: WebUser; passwordHash: string } | null> {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail) return null;
  const snap = await getAdminDb()
    .collection(WEB_USERS_COLLECTION)
    .where("email", "==", cleanEmail)
    .limit(1)
    .get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  const data = doc.data();
  return {
    user: mapWebUser(doc.id, data),
    passwordHash: String(data.passwordHash ?? ""),
  };
}

export async function getWebUserByPhone(phone: string): Promise<WebUser | null> {
  const cleanPhone = normalizePhone(phone);
  if (cleanPhone.length !== 10) return null;
  const snap = await getAdminDb()
    .collection(WEB_USERS_COLLECTION)
    .where("phone", "==", cleanPhone)
    .limit(1)
    .get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return mapWebUser(doc.id, doc.data());
}

export async function startWebEmailSignupOtp(input: {
  name: string;
  phone: string;
  email: string;
  password: string;
}): Promise<{
  email: string;
  deliveryMode: "resend" | "smtp" | "dev_fallback";
  devOtp?: string;
}> {
  const name = String(input.name ?? "").trim();
  const phone = normalizePhone(input.phone);
  const email = normalizeEmail(input.email);
  const password = String(input.password ?? "");

  if (name.length < 2) {
    throw new WebAuthError("Please enter your full name.", 400);
  }
  if (!/^[6-9]\d{9}$/.test(phone)) {
    throw new WebAuthError(
      "Please enter a valid 10-digit Indian mobile number.",
      400,
    );
  }
  if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)) {
    throw new WebAuthError("Please enter a valid email address.", 400);
  }
  if (password.length < 6) {
    throw new WebAuthError("Password must be at least 6 characters.", 400);
  }

  const existingEmail = await getWebUserByEmail(email);
  if (existingEmail) {
    throw new WebAuthError(
      "An account already exists with this email. Please sign in instead.",
      409,
    );
  }

  const existingPhone = await getWebUserByPhone(phone);
  if (existingPhone) {
    throw new WebAuthError(
      "An account already exists with this mobile number. Please sign in instead.",
      409,
    );
  }

  const otp = String(randomInt(100000, 999999));
  const now = Date.now();
  const expiresAt = new Date(now + 10 * 60 * 1000).toISOString();

  const db = getAdminDb();
  await db
    .collection(WEB_EMAIL_OTPS_COLLECTION)
    .doc(otpDocId(email))
    .set({
      email,
      otpHash: hashOtp(email, otp),
      attempts: 0,
      expiresAt,
      createdAt: new Date(now).toISOString(),
      pendingUser: {
        name,
        phone,
        email,
        passwordHash: hashPassword(password),
      },
    });

  const emailResult = await sendVerificationOtpEmail({
    to: email,
    name,
    otp,
  });

  await recordWebTrackingEvent({
    eventType: "signup_otp_sent",
    email,
    phone,
    metadata: { deliveryMode: emailResult.provider },
  });

  return {
    email,
    deliveryMode: emailResult.provider,
    devOtp: emailResult.devOtp,
  };
}

export async function verifyWebEmailSignupOtp(input: {
  email: string;
  otp: string;
  pincode?: string;
}): Promise<WebUser> {
  const email = normalizeEmail(input.email);
  const otp = String(input.otp ?? "").replace(/\D/g, "").slice(0, 6);

  if (!email) {
    throw new WebAuthError("Email address is required.", 400);
  }
  if (otp.length !== 6) {
    throw new WebAuthError("Please enter the 6-digit OTP sent to your email.", 400);
  }

  const db = getAdminDb();
  const ref = db.collection(WEB_EMAIL_OTPS_COLLECTION).doc(otpDocId(email));
  const snap = await ref.get();

  if (!snap.exists) {
    throw new WebAuthError(
      "No OTP request found for this email. Please click Sign Up again.",
      400,
    );
  }

  const data = snap.data() as {
    otpHash?: string;
    attempts?: number;
    expiresAt?: string;
    pendingUser?: {
      name: string;
      phone: string;
      email: string;
      passwordHash: string;
    };
  };

  if (!data?.expiresAt || new Date(data.expiresAt).getTime() < Date.now()) {
    await ref.delete().catch(() => {});
    throw new WebAuthError(
      "Your OTP has expired. Please request a new OTP.",
      400,
    );
  }

  const attempts = Number(data.attempts || 0);
  if (attempts >= 5) {
    await ref.delete().catch(() => {});
    throw new WebAuthError(
      "Too many wrong OTP attempts. Please sign up again to get a new OTP.",
      429,
    );
  }

  const expected = Buffer.from(String(data.otpHash || ""), "utf8");
  const provided = Buffer.from(hashOtp(email, otp), "utf8");
  if (
    expected.length !== provided.length ||
    !timingSafeEqual(expected, provided)
  ) {
    await ref.set({ attempts: attempts + 1 }, { merge: true });
    throw new WebAuthError("Invalid OTP code. Please check your email and try again.", 400);
  }

  const pending = data.pendingUser;
  if (!pending) {
    throw new WebAuthError("Signup session expired. Please try again.", 400);
  }

  const duplicateEmail = await getWebUserByEmail(email);
  if (duplicateEmail) {
    await ref.delete().catch(() => {});
    throw new WebAuthError(
      "An account already exists with this email. Please sign in.",
      409,
    );
  }

  const uid = `web_${randomBytes(12).toString("hex")}`;
  const now = new Date().toISOString();
  const cleanPin = String(input.pincode || "")
    .replace(/\D/g, "")
    .slice(0, 6);
  const entry = cleanPin ? lookupPincode(cleanPin) : null;

  const userRecord: Record<string, unknown> = {
    uid,
    name: pending.name,
    email: pending.email,
    phone: pending.phone,
    passwordHash: pending.passwordHash,
    emailVerified: true,
    source: "website",
    accountType: "local_customer",
    salonName: "",
    gstNumber: "",
    udyamNumber: "",
    addressLine: "",
    address: "",
    city: entry?.district || entry?.city || "",
    state: entry?.state || "Maharashtra",
    pincode: cleanPin,
    region: cleanPin ? regionForPincode(cleanPin, entry?.district) : "pune",
    salonMember: false,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
  };

  await db.collection(WEB_USERS_COLLECTION).doc(uid).set(userRecord);
  await ref.delete().catch(() => {});

  const createdUser = mapWebUser(uid, userRecord);
  await recordWebTrackingEvent({
    eventType: "signup_completed",
    userId: createdUser.uid,
    email: createdUser.email,
    phone: createdUser.phone,
  });

  return createdUser;
}

export async function authenticateWebUser(input: {
  email: string;
  password: string;
}): Promise<WebUser> {
  const email = normalizeEmail(input.email);
  const password = String(input.password ?? "");

  if (!email || !password) {
    throw new WebAuthError("Please enter your email and password.", 400);
  }

  const found = await getWebUserByEmail(email);
  if (!found || !verifyPassword(password, found.passwordHash)) {
    throw new WebAuthError("Invalid email or password.", 401);
  }

  const now = new Date().toISOString();
  await getAdminDb()
    .collection(WEB_USERS_COLLECTION)
    .doc(found.user.uid)
    .set({ lastLoginAt: now, updatedAt: now }, { merge: true });

  await recordWebTrackingEvent({
    eventType: "login_success",
    userId: found.user.uid,
    email: found.user.email,
    phone: found.user.phone,
  });

  return { ...found.user, lastLoginAt: now, updatedAt: now };
}

export async function updateWebUserProfile(
  uid: string,
  input: Record<string, unknown>,
): Promise<WebUser | null> {
  const existing = await getWebUserByUid(uid);
  if (!existing) return null;

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { updatedAt: now };

  if (typeof input.name === "string" && input.name.trim()) {
    patch.name = input.name.trim();
  }
  if (typeof input.phone === "string") {
    const cleanPhone = normalizePhone(input.phone);
    if (cleanPhone.length === 10) patch.phone = cleanPhone;
  }

  const salonDetails =
    (input.salonDetails as Record<string, unknown> | undefined) ?? undefined;
  const pincode = String(input.pincode ?? salonDetails?.pincode ?? existing.pincode)
    .replace(/\D/g, "")
    .slice(0, 6);
  const city = String(input.city ?? salonDetails?.city ?? existing.city).trim();
  const state = String(input.state ?? salonDetails?.state ?? existing.state).trim();
  const address = String(
    input.address ?? salonDetails?.address ?? existing.address,
  ).trim();
  const salonName = String(
    input.salonName ?? salonDetails?.salonName ?? existing.salonName,
  ).trim();
  const gstNumber = String(
    input.gstNumber ?? input.gstin ?? salonDetails?.gstin ?? existing.gstNumber,
  )
    .trim()
    .toUpperCase();
  const udyamNumber = String(
    input.udyamNumber ?? salonDetails?.udyamNumber ?? existing.udyamNumber,
  )
    .trim()
    .toUpperCase();

  if (input.accountType === "salon_owner" || input.accountType === "local_customer") {
    patch.accountType = input.accountType;
    patch.salonMember = input.accountType === "salon_owner";
  }

  patch.pincode = pincode;
  patch.city = city;
  patch.state = state;
  patch.address = address;
  patch.addressLine = address;
  patch.salonName = salonName;
  patch.gstNumber = gstNumber;
  patch.udyamNumber = udyamNumber;
  patch.region = regionForPincode(pincode, city);

  await getAdminDb()
    .collection(WEB_USERS_COLLECTION)
    .doc(uid)
    .set(patch, { merge: true });

  await recordWebTrackingEvent({
    eventType: "profile_updated",
    userId: uid,
    email: existing.email,
    phone: String(patch.phone ?? existing.phone),
  });

  return getWebUserByUid(uid);
}
