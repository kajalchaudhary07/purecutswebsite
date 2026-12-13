import "server-only";

import pincodes from "@/data/pincodes.json";
import type { DecodedIdToken } from "firebase-admin/auth";

import { getAdminAuth, getAdminDb } from "./firebaseAdmin";

export type AccountType = "salon_owner" | "local_customer";
export type CustomerRegion = "pune" | "outside-pune";

export interface PureCutsUser {
  id: string;
  uid: string;
  name: string;
  email: string;
  phone: string;
  phoneE164: string;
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

export interface UserProfileInput {
  name?: string;
  email?: string;
  phone?: string;
  accountType?: string;
  salonName?: string;
  gstNumber?: string;
  udyamNumber?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
}

export class AccountExistsError extends Error {
  constructor() {
    super(
      "An account already exists with this mobile number. Please sign in instead.",
    );
    this.name = "AccountExistsError";
  }
}

const USERS_COLLECTION = "users";

type PincodeEntry = {
  district?: string;
  state?: string;
  city?: string;
};

export function normalizePhone(value: unknown): string {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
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

function normalizeAccountType(value: unknown): AccountType {
  return value === "salon_owner" || value === "salon"
    ? "salon_owner"
    : "local_customer";
}

function mapUser(id: string, data: Record<string, unknown>): PureCutsUser {
  const contactDetails =
    (data.contactDetails as Record<string, unknown> | undefined) ?? undefined;
  const deliveryDetails =
    (data.deliveryAddressDetails as Record<string, unknown> | undefined) ??
    undefined;

  const phone = normalizePhone(data.phone || contactDetails?.phone);
  const pincode = String(
    data.pincode ?? deliveryDetails?.pincode ?? "",
  )
    .replace(/\D/g, "")
    .slice(0, 6);
  // Support both website (`accountType`) and mobile-app (`role`) fields
  const accountType = normalizeAccountType(data.accountType ?? data.role);
  const addressLine = String(
    data.addressLine ?? data.address ?? deliveryDetails?.address ?? "",
  );
  const city = String(data.city ?? deliveryDetails?.city ?? "");
  const state = String(data.state ?? deliveryDetails?.state ?? "Maharashtra");
  const createdAt =
    typeof data.createdAt === "string"
      ? data.createdAt
      : new Date().toISOString();

  return {
    id,
    uid: typeof data.uid === "string" && data.uid ? data.uid : id,
    name: String(
      data.name || data.ownerName || contactDetails?.name || "PureCuts Customer",
    ),
    email: String(data.email ?? contactDetails?.email ?? ""),
    phone,
    phoneE164: String(data.phoneE164 ?? (phone ? `+91${phone}` : "")),
    accountType,
    salonName: String(data.salonName ?? ""),
    // Support both website (`gstNumber`) and mobile-app (`gst`) fields
    gstNumber: String(data.gstNumber ?? data.gst ?? ""),
    udyamNumber: String(data.udyamNumber ?? ""),
    addressLine,
    address: addressLine,
    city,
    state,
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

export async function verifyFirebaseIdToken(
  idToken: string,
): Promise<DecodedIdToken> {
  if (!idToken || typeof idToken !== "string") {
    throw new Error("Missing Firebase ID token.");
  }
  return getAdminAuth().verifyIdToken(idToken);
}

export async function getUserByUid(uid: string): Promise<PureCutsUser | null> {
  if (!uid) return null;
  const snap = await getAdminDb().collection(USERS_COLLECTION).doc(uid).get();
  if (!snap.exists) return null;
  return mapUser(snap.id, snap.data() ?? {});
}

export async function getUserByPhone(
  phone: string,
): Promise<PureCutsUser | null> {
  const cleanPhone = normalizePhone(phone);
  if (cleanPhone.length !== 10) return null;

  const col = getAdminDb().collection(USERS_COLLECTION);
  const snap = await col
    .where("phone", "in", [cleanPhone, `+91${cleanPhone}`])
    .limit(1)
    .get();

  if (!snap.empty) {
    const doc = snap.docs[0];
    return mapUser(doc.id, doc.data());
  }

  const e164Snap = await col
    .where("phoneE164", "==", `+91${cleanPhone}`)
    .limit(1)
    .get();

  if (!e164Snap.empty) {
    const doc = e164Snap.docs[0];
    return mapUser(doc.id, doc.data());
  }

  return null;
}

function locationDefaults(pincode: string, city?: string) {
  const entry = lookupPincode(pincode);
  return {
    city: city || entry?.district || entry?.city || "",
    state: entry?.state || "Maharashtra",
    region: regionForPincode(pincode, city),
  };
}

export async function getOrCreateUserFromToken(
  decoded: DecodedIdToken,
  options?: { pincode?: string },
): Promise<PureCutsUser> {
  const db = getAdminDb();
  const uid = decoded.uid;
  const tokenPhone = normalizePhone(decoded.phone_number);
  const now = new Date().toISOString();
  const pincode = String(options?.pincode ?? "")
    .replace(/\D/g, "")
    .slice(0, 6);

  const existingByUid = await getUserByUid(uid);
  if (existingByUid) {
    const patch: Record<string, unknown> = {
      accountType: existingByUid.accountType,
      lastLoginAt: now,
      updatedAt: now,
    };
    if (pincode && !existingByUid.pincode) {
      const defaults = locationDefaults(pincode, existingByUid.city);
      patch.pincode = pincode;
      patch.city = existingByUid.city || defaults.city;
      patch.state = existingByUid.state || defaults.state;
      patch.region = defaults.region;
    }
    await db.collection(USERS_COLLECTION).doc(uid).set(patch, { merge: true });
    return mapUser(uid, { ...existingByUid, ...patch });
  }

  if (tokenPhone) {
    const existingByPhone = await getUserByPhone(tokenPhone);
    if (existingByPhone) {
      const patch: Record<string, unknown> = {
        accountType: existingByPhone.accountType,
        lastLoginAt: now,
        updatedAt: now,
      };
      if (pincode && !existingByPhone.pincode) {
        const defaults = locationDefaults(pincode, existingByPhone.city);
        patch.pincode = pincode;
        patch.city = existingByPhone.city || defaults.city;
        patch.state = existingByPhone.state || defaults.state;
        patch.region = defaults.region;
      }
      await db
        .collection(USERS_COLLECTION)
        .doc(existingByPhone.id)
        .set(patch, { merge: true });
      return mapUser(existingByPhone.id, { ...existingByPhone, ...patch });
    }
  }

  const defaults = locationDefaults(pincode);
  const record: Record<string, unknown> = {
    uid,
    name: decoded.name || "PureCuts Customer",
    email: decoded.email || "",
    phone: tokenPhone,
    phoneE164: decoded.phone_number || (tokenPhone ? `+91${tokenPhone}` : ""),
    accountType: "local_customer",
    role: "local_customer",
    salonName: "",
    gstNumber: "",
    gst: "",
    udyamNumber: "",
    addressLine: "",
    address: "",
    city: defaults.city,
    state: defaults.state,
    pincode,
    region: defaults.region,
    salonMember: false,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
  };

  await db.collection(USERS_COLLECTION).doc(uid).set(record);
  return mapUser(uid, record);
}

export async function saveUserFromToken(
  decoded: DecodedIdToken,
  input: UserProfileInput,
): Promise<PureCutsUser> {
  const db = getAdminDb();
  const uid = decoded.uid;
  const now = new Date().toISOString();

  const phone = normalizePhone(input.phone);
  const tokenPhone = normalizePhone(decoded.phone_number);

  if (!tokenPhone) {
    throw new Error(
      "Your session has no verified mobile number. Please verify the OTP again.",
    );
  }

  if (phone !== tokenPhone) {
    throw new Error(
      "The mobile number does not match the OTP-verified number. Please request a new OTP.",
    );
  }

  const existingByUid = await getUserByUid(uid);
  const existingByPhone = await getUserByPhone(phone);

  if (existingByPhone && existingByPhone.id !== uid) {
    throw new AccountExistsError();
  }

  const pincode = String(input.pincode ?? "")
    .replace(/\D/g, "")
    .slice(0, 6);
  const defaults = locationDefaults(pincode, input.city);
  const accountType = normalizeAccountType(input.accountType);
  const addressLine = String(input.address ?? "").trim();
  const cleanGst =
    accountType === "salon_owner"
      ? String(input.gstNumber ?? "").trim().toUpperCase()
      : "";

  const record: Record<string, unknown> = {
    uid,
    name: String(input.name ?? "").trim(),
    email: String(input.email ?? "").trim().toLowerCase(),
    phone,
    phoneE164: decoded.phone_number || `+91${phone}`,
    accountType,
    role: accountType,
    salonName:
      accountType === "salon_owner"
        ? String(input.salonName ?? "").trim()
        : "",
    gstNumber: cleanGst,
    gst: cleanGst,
    udyamNumber:
      accountType === "salon_owner"
        ? String(input.udyamNumber ?? "").trim().toUpperCase()
        : "",
    addressLine,
    address: addressLine,
    city: input.city || defaults.city,
    state: input.state || defaults.state,
    pincode,
    region: defaults.region,
    salonMember: accountType === "salon_owner",
    createdAt: existingByUid?.createdAt || now,
    updatedAt: now,
    lastLoginAt: now,
  };

  await db.collection(USERS_COLLECTION).doc(uid).set(record, { merge: true });
  return mapUser(uid, record);
}
