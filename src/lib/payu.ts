import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

export interface PayUConfig {
  configured: boolean;
  key: string;
  salt: string;
  mode: "test" | "live";
  actionUrl: string;
}

export interface PayURequestFields {
  key: string;
  salt: string;
  txnid: string;
  amount: string;
  productinfo: string;
  firstname: string;
  email: string;
  phone?: string;
  udf1?: string;
  udf2?: string;
  udf3?: string;
  udf4?: string;
  udf5?: string;
}

export interface PayUResponseFields {
  salt: string;
  status: string;
  key: string;
  txnid: string;
  amount: string;
  productinfo: string;
  firstname: string;
  email: string;
  additionalCharges?: string;
  udf1?: string;
  udf2?: string;
  udf3?: string;
  udf4?: string;
  udf5?: string;
}

export function getPayUConfig(): PayUConfig {
  const key = String(process.env.PAYU_MERCHANT_KEY ?? "").trim();
  const salt = String(process.env.PAYU_SALT ?? "").trim();
  const mode =
    String(process.env.PAYU_MODE ?? "test").trim().toLowerCase() === "live"
      ? "live"
      : "test";

  return {
    configured: Boolean(key && salt),
    key,
    salt,
    mode,
    actionUrl:
      mode === "live"
        ? "https://secure.payu.in/_payment"
        : "https://test.payu.in/_payment",
  };
}

export function sha512(value: string): string {
  return createHash("sha512").update(value).digest("hex");
}

export function payuRequestHash(fields: PayURequestFields): string {
  const sequence = [
    fields.key,
    fields.txnid,
    fields.amount,
    fields.productinfo,
    fields.firstname,
    fields.email,
    fields.udf1 ?? "",
    fields.udf2 ?? "",
    fields.udf3 ?? "",
    fields.udf4 ?? "",
    fields.udf5 ?? "",
    "",
    "",
    "",
    "",
    "",
    fields.salt,
  ].join("|");

  return sha512(sequence);
}

export function payuReverseHash(fields: PayUResponseFields): string {
  const baseSequence = [
    fields.salt,
    fields.status,
    "",
    "",
    "",
    "",
    "",
    fields.udf5 ?? "",
    fields.udf4 ?? "",
    fields.udf3 ?? "",
    fields.udf2 ?? "",
    fields.udf1 ?? "",
    fields.email,
    fields.firstname,
    fields.productinfo,
    fields.amount,
    fields.txnid,
    fields.key,
  ];

  const sequence = (
    fields.additionalCharges
      ? [fields.additionalCharges, ...baseSequence]
      : baseSequence
  ).join("|");

  return sha512(sequence);
}

export function verifyPayUReverseHash(
  payload: Record<string, string>,
): boolean {
  const config = getPayUConfig();
  if (!config.configured) return false;

  const provided = String(payload.hash ?? "").trim().toLowerCase();
  if (!provided) return false;

  const expected = payuReverseHash({
    salt: config.salt,
    status: String(payload.status ?? ""),
    key: String(payload.key ?? ""),
    txnid: String(payload.txnid ?? ""),
    amount: String(payload.amount ?? ""),
    productinfo: String(payload.productinfo ?? ""),
    firstname: String(payload.firstname ?? ""),
    email: String(payload.email ?? ""),
    additionalCharges: String(payload.additionalCharges ?? ""),
    udf1: String(payload.udf1 ?? ""),
    udf2: String(payload.udf2 ?? ""),
    udf3: String(payload.udf3 ?? ""),
    udf4: String(payload.udf4 ?? ""),
    udf5: String(payload.udf5 ?? ""),
  }).toLowerCase();

  const expectedBuffer = Buffer.from(expected, "utf8");
  const providedBuffer = Buffer.from(provided, "utf8");

  return (
    expectedBuffer.length === providedBuffer.length &&
    timingSafeEqual(expectedBuffer, providedBuffer)
  );
}

export function buildPayUFields(input: {
  txnid: string;
  orderNumber: string;
  amount: number;
  firstname: string;
  email: string;
  phone: string;
  surl: string;
  furl: string;
}): Record<string, string> {
  const config = getPayUConfig();
  if (!config.configured) {
    throw new Error(
      "PayU is not configured. Set PAYU_MERCHANT_KEY and PAYU_SALT on the server.",
    );
  }

  const fields: Record<string, string> = {
    key: config.key,
    txnid: input.txnid,
    amount: Number(input.amount).toFixed(2),
    productinfo: `PureCuts Order ${input.orderNumber}`,
    firstname: input.firstname,
    email: input.email,
    phone: input.phone,
    surl: input.surl,
    furl: input.furl,
    udf1: input.orderNumber,
    udf2: input.phone,
    udf3: "",
    udf4: "",
    udf5: "",
    service_provider: "payu_paisa",
  };

  fields.hash = payuRequestHash({
    key: config.key,
    salt: config.salt,
    txnid: fields.txnid,
    amount: fields.amount,
    productinfo: fields.productinfo,
    firstname: fields.firstname,
    email: fields.email,
    phone: fields.phone,
    udf1: fields.udf1,
    udf2: fields.udf2,
    udf3: fields.udf3,
    udf4: fields.udf4,
    udf5: fields.udf5,
  });

  return fields;
}

export function getSiteOrigin(request: NextRequest): string {
  const configured = String(process.env.NEXT_PUBLIC_SITE_URL ?? "").trim();
  if (configured) return configured.replace(/\/+$/, "");

  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const host = forwardedHost || request.headers.get("host");
  const protocol =
    forwardedProto || request.nextUrl.protocol.replace(":", "") || "https";

  if (host) return `${protocol}://${host}`;
  return request.nextUrl.origin;
}
