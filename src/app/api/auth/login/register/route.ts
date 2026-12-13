import { NextRequest, NextResponse } from "next/server";

import {
  AdminNotConfiguredError,
  isFirebaseAdminConfigured,
} from "@/lib/firebaseAdmin";
import {
  AccountExistsError,
  saveUserFromToken,
  verifyFirebaseIdToken,
} from "@/lib/firebaseUsers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normalize(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export async function GET() {
  return NextResponse.json({
    success: true,
    message: "PureCuts registration API is working.",
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const name = normalize(body.name);
    const email = normalize(body.email).toLowerCase();
    const phone = normalize(body.phone).replace(/\D/g, "");

    const accountType =
      body.accountType === "salon_owner" ? "salon_owner" : "local_customer";

    const address = normalize(body.address);
    const city = normalize(body.city);
    const state = normalize(body.state);
    const pincode = normalize(body.pincode).replace(/\D/g, "").slice(0, 6);

    const salonName = normalize(body.salonName);
    const gstNumber = normalize(body.gstNumber).toUpperCase();
    const udyamNumber = normalize(body.udyamNumber).toUpperCase();

    const idToken = normalize(body.idToken);

    if (!name) {
      return NextResponse.json(
        { success: false, error: "Please enter your full name." },
        { status: 400 },
      );
    }

    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid email address." },
        { status: 400 },
      );
    }

    if (!/^\d{10}$/.test(phone)) {
      return NextResponse.json(
        {
          success: false,
          error: "Please enter a valid 10-digit phone number.",
        },
        { status: 400 },
      );
    }

    if (!address) {
      return NextResponse.json(
        { success: false, error: "Please enter your address." },
        { status: 400 },
      );
    }

    if (!city) {
      return NextResponse.json(
        { success: false, error: "Please enter your city." },
        { status: 400 },
      );
    }

    if (!state) {
      return NextResponse.json(
        { success: false, error: "Please enter your state." },
        { status: 400 },
      );
    }

    if (pincode.length !== 6) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid six-digit pincode." },
        { status: 400 },
      );
    }

    if (accountType === "salon_owner" && !salonName) {
      return NextResponse.json(
        {
          success: false,
          error: "Please enter your salon or business name.",
        },
        { status: 400 },
      );
    }

    if (!isFirebaseAdminConfigured) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Registration is temporarily unavailable because Firebase Admin credentials are missing on the server.",
        },
        { status: 503 },
      );
    }

    if (!idToken) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Please verify your mobile number with the OTP before creating your account.",
        },
        { status: 401 },
      );
    }

    let decoded;
    try {
      decoded = await verifyFirebaseIdToken(idToken);
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: "Your OTP session has expired. Please verify the OTP again.",
        },
        { status: 401 },
      );
    }

    const createdUser = await saveUserFromToken(decoded, {
      name,
      email,
      phone,
      accountType,
      salonName,
      gstNumber,
      udyamNumber,
      address,
      city,
      state,
      pincode,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Your PureCuts account has been created successfully.",
        user: createdUser,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof AccountExistsError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 409 },
      );
    }

    if (error instanceof AdminNotConfiguredError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 503 },
      );
    }

    const message =
      error instanceof Error ? error.message : "Unable to create your account.";

    console.error("Registration error:", error);

    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}
