import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error:
        "OTP delivery is handled by Firebase Phone Authentication. Please use the sign-in or registration page.",
    },
    { status: 410 },
  );
}
