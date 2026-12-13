import { NextRequest, NextResponse } from "next/server";

import { verifyAdminFromRequest } from "@/lib/adminSession";
import { seedProductsToFirestore } from "@/lib/firebaseProducts";

export async function POST(request: NextRequest) {
  try {
    const admin = await verifyAdminFromRequest(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Admin authentication required." },
        { status: 401 },
      );
    }

    const result = await seedProductsToFirestore();
    return NextResponse.json(result);
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to seed products.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
