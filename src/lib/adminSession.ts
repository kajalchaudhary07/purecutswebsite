import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

import {
  getAdminAuth,
  getAdminDb,
  isFirebaseAdminConfigured,
} from "./firebaseAdmin";

export const ADMIN_SESSION_COOKIE = "purecuts_admin_session";
export const ADMIN_GATE_COOKIE = "purecuts_admin_gate";
const ADMIN_SESSION_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 hours

export interface AdminUser {
  uid: string;
  email: string;
  name: string;
  role: string;
}

interface AdminSessionPayload extends AdminUser {
  exp: number;
}

function getAdminSessionSecret(): string {
  const explicit = (process.env.AUTH_SESSION_SECRET || "").trim();
  if (explicit) return `admin:${explicit}`;

  const seed = (
    process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 ||
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
    "purecuts-dev-local-admin-secret"
  ).trim();

  return createHash("sha256").update(`purecuts-admin:${seed}`).digest("hex");
}

export function signAdminSessionToken(admin: AdminUser): string {
  const payload: AdminSessionPayload = {
    ...admin,
    exp: Math.floor(Date.now() / 1000) + ADMIN_SESSION_MAX_AGE_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = createHmac("sha256", getAdminSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyAdminSessionToken(
  token: string | undefined | null,
): AdminSessionPayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = createHmac("sha256", getAdminSessionSecret())
    .update(encoded)
    .digest("base64url");

  const expectedBuf = Buffer.from(expectedSig, "utf8");
  const providedBuf = Buffer.from(providedSig, "utf8");
  if (
    expectedBuf.length !== providedBuf.length ||
    !timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as AdminSessionPayload;
    if (!parsed?.uid || typeof parsed.exp !== "number") return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function lookupActiveAdminByUid(
  uid: string,
  fallbackEmail = "",
): Promise<AdminUser | null> {
  if (!isFirebaseAdminConfigured || !uid) return null;
  const snap = await getAdminDb().collection("admins").doc(uid).get();
  if (!snap.exists) return null;

  const data = snap.data() as Record<string, unknown>;
  if (data.active === false) return null;

  return {
    uid: snap.id,
    email: String(data.email ?? fallbackEmail ?? "").trim(),
    name: String(data.name ?? "PureCuts Admin").trim(),
    role: String(data.role ?? "admin").trim(),
  };
}

export async function verifyFirebaseIdTokenAsAdmin(
  idToken: string,
): Promise<AdminUser | null> {
  if (!isFirebaseAdminConfigured || !idToken) return null;
  const decoded = await getAdminAuth().verifyIdToken(idToken);
  return lookupActiveAdminByUid(decoded.uid, decoded.email ?? "");
}

export async function verifyAdminFromRequest(
  request: NextRequest,
): Promise<AdminUser | null> {
  const rawToken = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const payload = verifyAdminSessionToken(rawToken);
  if (!payload) return null;

  return lookupActiveAdminByUid(payload.uid, payload.email);
}

export function setAdminSessionCookie(
  response: NextResponse,
  admin: AdminUser,
): void {
  const token = signAdminSessionToken(admin);
  response.cookies.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ADMIN_SESSION_MAX_AGE_SECONDS,
  });
}

export function clearAdminSessionCookie(response: NextResponse): void {
  response.cookies.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export function getAdminPortalKey(): string {
  return (process.env.ADMIN_PORTAL_KEY || "").trim();
}

export function isPortalKeyMatch(candidate: string | undefined | null): boolean {
  const configured = getAdminPortalKey();
  const provided = String(candidate ?? "").trim();
  if (!configured || !provided) return false;

  const expectedBuf = Buffer.from(configured, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  return (
    expectedBuf.length === providedBuf.length &&
    timingSafeEqual(expectedBuf, providedBuf)
  );
}

export function signAdminGateToken(): string {
  const payload = {
    gate: "ok",
    exp: Math.floor(Date.now() / 1000) + ADMIN_SESSION_MAX_AGE_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = createHmac("sha256", getAdminSessionSecret())
    .update(`gate:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyAdminGateToken(
  token: string | undefined | null,
): boolean {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return false;

  const expectedSig = createHmac("sha256", getAdminSessionSecret())
    .update(`gate:${encoded}`)
    .digest("base64url");

  const expectedBuf = Buffer.from(expectedSig, "utf8");
  const providedBuf = Buffer.from(providedSig, "utf8");
  if (
    expectedBuf.length !== providedBuf.length ||
    !timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return false;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as { gate?: string; exp?: number };
    return (
      parsed?.gate === "ok" &&
      typeof parsed.exp === "number" &&
      parsed.exp >= Math.floor(Date.now() / 1000)
    );
  } catch {
    return false;
  }
}

export function setAdminGateCookie(response: NextResponse): void {
  response.cookies.set(ADMIN_GATE_COOKIE, signAdminGateToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ADMIN_SESSION_MAX_AGE_SECONDS,
  });
}

export function clearAdminGateCookie(response: NextResponse): void {
  response.cookies.set(ADMIN_GATE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export function hasAdminGateInRequest(request: NextRequest): boolean {
  return (
    verifyAdminGateToken(request.cookies.get(ADMIN_GATE_COOKIE)?.value) ||
    Boolean(verifyAdminSessionToken(request.cookies.get(ADMIN_SESSION_COOKIE)?.value))
  );
}

