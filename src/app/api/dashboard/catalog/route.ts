import { NextRequest, NextResponse } from "next/server";

import { verifyAdminFromRequest } from "@/lib/adminSession";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebaseAdmin";
import { COUPONS_DATA } from "@/db/seed-data";
import { productStockAvailable, stockCount } from "@/lib/stock";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toIsoString(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    value &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof (value as { toDate: () => Date }).toDate === "function"
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return "";
}

async function requireAdmin(request: NextRequest) {
  if (!isFirebaseAdminConfigured) {
    return {
      error: NextResponse.json(
        { success: false, error: "Firebase Admin is not configured." },
        { status: 503 },
      ),
    };
  }
  const admin = await verifyAdminFromRequest(request);
  if (!admin) {
    return {
      error: NextResponse.json(
        { success: false, error: "Admin authentication required." },
        { status: 401 },
      ),
    };
  }
  return { admin };
}

export async function GET(request: NextRequest) {
  try {
    const gate = await requireAdmin(request);
    if ("error" in gate) return gate.error;

    const db = getAdminDb();
    const [productsSnap, couponsSnap, bannersSnap, reviewsSnap] =
      await Promise.all([
        db.collection("products").limit(300).get(),
        db.collection("web_coupons").get(),
        db.collection("banners").limit(100).get(),
        db.collection("web_reviews").limit(200).get(),
      ]);

    const products = productsSnap.docs.map((doc) => {
      const d = doc.data() as Record<string, unknown>;
      const customerPrice =
        typeof d.sellingPrice === "number" && d.sellingPrice > 0
          ? d.sellingPrice
          : Number(d.price ?? d.customerPrice ?? 0);
      const salonPunePrice =
        typeof d.salonPunePrice === "number" && d.salonPunePrice > 0
          ? d.salonPunePrice
          : Math.round(customerPrice * 0.75);
      const salonOutsidePunePrice =
        typeof d.salonOutsidePunePrice === "number" &&
        d.salonOutsidePunePrice > 0
          ? d.salonOutsidePunePrice
          : Math.round(customerPrice * 0.82);

      const image = String(
        d.imageUrl ||
          d.image ||
          d.thumbnailUrl ||
          d.thumbnail ||
          (Array.isArray(d.images) && d.images[0]) ||
          "",
      );

      return {
        id: doc.id,
        name: String(d.name ?? d.title ?? doc.id),
        brand: String(d.brand ?? "PureCuts"),
        category: String(d.category ?? "General"),
        slug: String(d.slug ?? doc.id),
        image,
        customerPrice,
        salonPunePrice,
        salonOutsidePunePrice,
        stock: stockCount(d) ?? 0,
        inStock: productStockAvailable(d, Array.isArray(d.variants) ? d.variants : null),
      };
    });

    const savedCouponsMap = new Map<string, Record<string, unknown>>();
    for (const doc of couponsSnap.docs) {
      savedCouponsMap.set(doc.id.toUpperCase(), {
        code: doc.id.toUpperCase(),
        ...(doc.data() as Record<string, unknown>),
        source: "firebase",
      });
    }

    for (const seedCoupon of COUPONS_DATA) {
      const code = seedCoupon.code.toUpperCase();
      if (!savedCouponsMap.has(code)) {
        savedCouponsMap.set(code, {
          ...seedCoupon,
          code,
          source: "default",
        });
      }
    }

    const coupons = Array.from(savedCouponsMap.values()).filter((c) => c.deleted !== true).map((c) => ({
      code: String(c.code ?? ""),
      discountType: c.discountType === "flat" ? "flat" : "percentage",
      discountValue: Number(c.discountValue ?? 0),
      minOrderValue: Number(c.minOrderValue ?? 0),
      maxDiscount: Number(c.maxDiscount ?? 0),
      description: String(c.description ?? ""),
      isActive: c.isActive !== false,
      source: String(c.source ?? "firebase"),
    }));

    const banners = bannersSnap.docs
      .map((doc) => {
        const d = doc.data() as Record<string, unknown>;
        return {
          id: doc.id,
          title: String(d.title ?? ""),
          image: String(d.image || d.mediaUrl || ""),
          mediaType: String(d.mediaType ?? "image"),
          link: String(d.link ?? ""),
          active: d.active !== false,
          createdAt: toIsoString(d.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const reviews = reviewsSnap.docs
      .map((doc) => {
        const d = doc.data() as Record<string, unknown>;
        return {
          id: doc.id,
          productId: String(d.productId ?? ""),
          productName: String(d.productName ?? ""),
          userName: String(d.userName ?? "Customer"),
          rating: Number(d.rating ?? 5),
          title: String(d.title ?? ""),
          comment: String(d.comment ?? ""),
          status: String(d.status ?? "approved"),
          createdAt: toIsoString(d.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return NextResponse.json({
      success: true,
      products,
      coupons,
      banners,
      reviews,
    });
  } catch (error) {
    console.error("API /api/dashboard/catalog GET error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load catalog data." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const gate = await requireAdmin(request);
    if ("error" in gate) return gate.error;

    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const resource = String(body.resource ?? "");
    const db = getAdminDb();
    const now = new Date().toISOString();

    if (resource === "coupon") {
      const code = String(body.code ?? "")
        .replace(/\s+/g, "")
        .toUpperCase();
      if (!code || code.length < 3) {
        return NextResponse.json(
          { success: false, error: "Coupon code must be at least 3 chars." },
          { status: 400 },
        );
      }
      const couponDoc = {
        code,
        discountType: body.discountType === "flat" ? "flat" : "percentage",
        discountValue: Math.max(1, Number(body.discountValue ?? 10)),
        minOrderValue: Math.max(0, Number(body.minOrderValue ?? 0)),
        maxDiscount: Math.max(0, Number(body.maxDiscount ?? 0)),
        description: String(body.description ?? "").trim(),
        isActive: body.isActive !== false,
        deleted: false,
        updatedAt: now,
        createdAt: now,
      };
      await db.collection("web_coupons").doc(code).set(couponDoc, { merge: true });
      return NextResponse.json({ success: true, coupon: couponDoc });
    }

    if (resource === "banner") {
      const title = String(body.title ?? "").trim();
      const image = String(body.image ?? "").trim();
      if (!image) {
        return NextResponse.json(
          { success: false, error: "Banner image URL is required." },
          { status: 400 },
        );
      }
      const bannerDoc = {
        title: title || "Promotional Banner",
        image,
        mediaUrl: image,
        mediaType: "image",
        link: String(body.link ?? "/category/all").trim() || "/category/all",
        active: body.active !== false,
        createdAt: now,
      };
      const ref = await db.collection("banners").add(bannerDoc);
      return NextResponse.json({
        success: true,
        banner: { id: ref.id, ...bannerDoc },
      });
    }

    return NextResponse.json(
      { success: false, error: "Unsupported catalog resource." },
      { status: 400 },
    );
  } catch (error) {
    console.error("API /api/dashboard/catalog POST error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to save item." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const gate = await requireAdmin(request);
    if ("error" in gate) return gate.error;

    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const resource = String(body.resource ?? "");
    const id = String(body.id ?? "").trim();
    if (!id) {
      return NextResponse.json(
        { success: false, error: "Item ID is required." },
        { status: 400 },
      );
    }

    const db = getAdminDb();
    const now = new Date().toISOString();

    if (resource === "product") {
      const customerPrice = Math.max(0, Number(body.customerPrice ?? 0));
      const salonPunePrice = Math.max(0, Number(body.salonPunePrice ?? 0));
      const salonOutsidePunePrice = Math.max(
        0,
        Number(body.salonOutsidePunePrice ?? 0),
      );
      const stock = Math.max(0, Math.round(Number(body.stock ?? 0)));

      await db
        .collection("products")
        .doc(id)
        .set(
          {
            sellingPrice: customerPrice,
            price: customerPrice,
            customerPrice,
            salonPunePrice,
            salonOutsidePunePrice,
            stock,
            inStock: stock > 0,
            stockStatus: stock > 0 ? "in_stock" : "out_of_stock",
            stock_status: stock > 0 ? "in_stock" : "out_of_stock",
            updatedAt: now,
          },
          { merge: true },
        );

      return NextResponse.json({ success: true });
    }

    if (resource === "coupon") {
      const seed = COUPONS_DATA.find((coupon) => coupon.code.toUpperCase() === id.toUpperCase());
      const existingCoupon = await db.collection("web_coupons").doc(id.toUpperCase()).get();
      await db
        .collection("web_coupons")
        .doc(id.toUpperCase())
        .set(
          {
            ...(!existingCoupon.exists ? seed || {} : {}),
            code: id.toUpperCase(),
            isActive: Boolean(body.isActive),
            updatedAt: now,
          },
          { merge: true },
        );
      return NextResponse.json({ success: true });
    }

    if (resource === "banner") {
      await db
        .collection("banners")
        .doc(id)
        .set(
          {
            active: Boolean(body.active),
            updatedAt: now,
          },
          { merge: true },
        );
      return NextResponse.json({ success: true });
    }

    if (resource === "review") {
      const status = body.status === "hidden" ? "hidden" : "approved";
      await db
        .collection("web_reviews")
        .doc(id)
        .set({ status, updatedAt: now }, { merge: true });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { success: false, error: "Unsupported catalog resource." },
      { status: 400 },
    );
  } catch (error) {
    console.error("API /api/dashboard/catalog PATCH error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update item." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const gate = await requireAdmin(request);
    if ("error" in gate) return gate.error;

    const resource = request.nextUrl.searchParams.get("resource") || "";
    const id = (request.nextUrl.searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json(
        { success: false, error: "ID is required." },
        { status: 400 },
      );
    }

    const db = getAdminDb();
    if (resource === "coupon") {
      await db.collection("web_coupons").doc(id.toUpperCase()).set({ code: id.toUpperCase(), deleted: true, isActive: false, updatedAt: new Date().toISOString() }, { merge: true });
      return NextResponse.json({ success: true });
    }
    if (resource === "banner") {
      await db.collection("banners").doc(id).delete();
      return NextResponse.json({ success: true });
    }
    if (resource === "review") {
      await db.collection("web_reviews").doc(id).delete();
      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { success: false, error: "Unsupported delete resource." },
      { status: 400 },
    );
  } catch (error) {
    console.error("API /api/dashboard/catalog DELETE error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete item." },
      { status: 500 },
    );
  }
}
