import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

export const WEB_SESSION_COOKIE = "purecuts_web_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

export interface WebSessionPayload {
  uid: string;
  email: string;
  phone: string;
  exp: number;
}

function getSessionSecret(): string {
  const explicit = (process.env.AUTH_SESSION_SECRET || "").trim();
  if (explicit) return explicit;

  const seed = (
    process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 ||
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
    "purecuts-dev-local-session-secret"
  ).trim();

  return createHash("sha256").update(`purecuts-web:${seed}`).digest("hex");
}

export function signWebSessionToken(input: {
  uid: string;
  email: string;
  phone: string;
}): string {
  const payload: WebSessionPayload = {
    uid: input.uid,
    email: input.email,
    phone: input.phone,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyWebSessionToken(
  token: string | undefined | null,
): WebSessionPayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    providedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as WebSessionPayload;
    if (!parsed?.uid || !parsed?.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getWebSessionFromRequest(
  request: NextRequest,
): WebSessionPayload | null {
  const raw = request.cookies.get(WEB_SESSION_COOKIE)?.value;
  return verifyWebSessionToken(raw);
}

export function setWebSessionCookie(
  response: NextResponse,
  input: { uid: string; email: string; phone: string },
) {
  const token = signWebSessionToken(input);
  response.cookies.set({
    name: WEB_SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearWebSessionCookie(response: NextResponse) {
  response.cookies.set({
    name: WEB_SESSION_COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
