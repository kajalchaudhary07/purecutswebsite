// src/lib/products.ts - Exclusively powered by Firebase Firestore
import { Product, Category, FilterOptions, BlogPost, Coupon, Review, Brand } from "./types";
import { scoreAndFilterProducts } from "./search";
import { BLOG_POSTS_DATA, COUPONS_DATA } from "@/db/seed-data";
import {
  fetchAllProductsFromFirebase,
  fetchProductsByCategoryFromFirebase,
  fetchCategoriesFromFirebase,
  fetchBrandsFromFirebase,
  FALLBACK_BRANDS,
  fetchProductBySlug as fetchFirebaseProductBySlug,
} from "./firebaseProducts";
import { isFirebaseConfigured } from "./firebase";
import { getAdminDb, isFirebaseAdminConfigured } from "./firebaseAdmin";

export async function ensureDbInitialized() {
  return;
}

/**
 * Fetch all categories with live product counts directly from Firestore
 */
export async function getCategories(): Promise<Category[]> {
  try {
    const fbCats = await fetchCategoriesFromFirebase();
    if (fbCats && fbCats.length > 0) return fbCats;
  } catch (err) {
    console.warn("getCategories Firebase error:", err);
  }
  return [];
}

/**
 * Fetch all brands with live product counts directly from Firestore
 */
export async function getBrands(): Promise<Brand[]> {
  try {
    const fbBrands = await fetchBrandsFromFirebase();
    if (fbBrands && fbBrands.length > 0) return fbBrands;
  } catch (err) {
    console.warn("getBrands Firebase error:", err);
  }
  return FALLBACK_BRANDS;
}

/**
 * Core Product Query & Filtering Engine - 100% powered by Firebase Firestore
 */
export async function getProducts(options: FilterOptions = {}): Promise<{
  products: Product[];
  total: number;
  brands: { name: string; count: number }[];
  categories: { name: string; slug: string; count: number }[];
}> {
  // 1. Fetch strictly from Firebase Firestore
  let sourceProducts: Product[] = [];
  try {
    sourceProducts = await fetchProductsByCategoryFromFirebase(options.category || "all");
  } catch (fbErr) {
    console.warn("Firestore fetch error:", fbErr);
    sourceProducts = [];
  }

  let filtered = [...sourceProducts];

  // 2. Subcategory filter
  if (options.subcategory && options.subcategory !== "all") {
    filtered = filtered.filter((p) => p.subcategorySlug === options.subcategory);
  }

  // 3. Brand filter
  if (options.brand && options.brand !== "all") {
    const brandLower = options.brand.toLowerCase();
    filtered = filtered.filter(
      (p) =>
        p.brand.toLowerCase() === brandLower ||
        p.brand.toLowerCase().includes(brandLower) ||
        brandLower.includes(p.brand.toLowerCase())
    );
  }

  // 4. Price range filter
  if (options.minPrice !== undefined && options.minPrice > 0) {
    filtered = filtered.filter((p) => p.price >= (options.minPrice ?? 0));
  }

  if (options.maxPrice !== undefined && options.maxPrice < 50000) {
    filtered = filtered.filter((p) => p.price <= (options.maxPrice ?? 50000));
  }

  // 5. Stock status filter
  if (options.inStockOnly) {
    filtered = filtered.filter((p) => p.inStock);
  }

  // 6. Salon Pro filter
  if (options.salonProOnly) {
    filtered = filtered.filter((p) => p.isSalonPro);
  }

  // 7. Powerful Smart Fuzzy & Compound Search across Firestore products
  if (options.search && options.search.trim()) {
    filtered = scoreAndFilterProducts(filtered, options.search);
  }

  // 8. Deals of the day filter
  if (options.isDeal) {
    filtered = filtered.filter((p) => p.isDealOfTheDay);
  }

  // 9. Haircare hero filter
  if (options.isHero) {
    filtered = filtered.filter((p) => p.isHairCareHero);
  }

  // 10. Explicit Sorting
  if (options.sortBy === "price-asc") {
    filtered.sort((a, b) => a.price - b.price);
  } else if (options.sortBy === "price-desc") {
    filtered.sort((a, b) => b.price - a.price);
  } else if (options.sortBy === "rating") {
    filtered.sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0));
  } else if (options.sortBy === "discount") {
    filtered.sort((a, b) => (b.discountPercent || 0) - (a.discountPercent || 0));
  }

  // 11. Compute live facet counts from Firestore products
  const facetProducts: Product[] =
    options.category && options.category !== "all" && sourceProducts.length > 0
      ? sourceProducts
      : await fetchAllProductsFromFirebase();

  const brandMap = new Map<string, number>();
  const catMap = new Map<string, { name: string; slug: string; count: number }>();
  facetProducts.forEach((p) => {
    if (p.brand) {
      brandMap.set(p.brand, (brandMap.get(p.brand) || 0) + 1);
    }
    if (p.categorySlug) {
      const ex = catMap.get(p.categorySlug);
      if (ex) ex.count += 1;
      else catMap.set(p.categorySlug, { name: p.category, slug: p.categorySlug, count: 1 });
    }
  });

  const limit = options.limit || 24;
  const page = options.page || 1;
  const offset = (page - 1) * limit;
  const pagedProducts = filtered.slice(offset, offset + limit);

  return {
    products: pagedProducts,
    total: filtered.length,
    brands: Array.from(brandMap.entries()).map(([name, count]) => ({ name, count })),
    categories: Array.from(catMap.values()),
  };
}

/**
 * Fetch a single product by slug strictly from Firestore
 */
export async function getProductBySlug(slug: string): Promise<{
  product: Product | null;
  relatedProducts: Product[];
  reviews: Review[];
}> {
  try {
    const fbProd = await fetchFirebaseProductBySlug(slug);
    if (fbProd) {
      const related = (await fetchProductsByCategoryFromFirebase(fbProd.categorySlug))
        .filter((p) => p.slug !== slug && p.id !== fbProd.id)
        .slice(0, 4);

      let liveReviews: Review[] = [];
      if (isFirebaseAdminConfigured) {
        try {
          const revSnap = await getAdminDb()
            .collection("web_reviews")
            .where("productId", "==", String(fbProd.id))
            .limit(50)
            .get();
          liveReviews = revSnap.docs
            .map((doc) => {
              const d = doc.data() as Record<string, unknown>;
              return {
                id: doc.id,
                productId: fbProd.id,
                userName: String(d.userName ?? "Customer"),
                rating: Math.min(5, Math.max(1, Number(d.rating ?? 5))),
                title: d.title ? String(d.title) : null,
                comment: String(d.comment ?? ""),
                status: String(d.status ?? "approved"),
                verifiedPurchase: Boolean(d.verifiedPurchase),
                createdAt: d.createdAt
                  ? new Date(String(d.createdAt))
                  : new Date(),
              };
            })
            .filter((r) => r.status === "approved")
            .sort(
              (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
            )
            .map(({ status: _ignored, ...rest }) => {
              void _ignored;
              return rest;
            });
        } catch (revErr) {
          console.warn("Firebase web_reviews lookup error:", revErr);
        }
      }

      return {
        product: fbProd,
        relatedProducts: related,
        reviews: liveReviews,
      };
    }
  } catch (e) {
    console.warn("Firebase getProductBySlug error:", e);
  }

  return { product: null, relatedProducts: [], reviews: [] };
}

/**
 * Homepage: Haircare Heroes strictly from Firestore
 */
export async function getHairCareHeroes(): Promise<Product[]> {
  try {
    const prods = await fetchProductsByCategoryFromFirebase("haircare");
    const heroes = prods.filter((p) => p.isHairCareHero || p.isBestseller || p.isFeatured);
    if (heroes.length > 0) return heroes.slice(0, 8);
    if (prods.length > 0) return prods.slice(0, 8);
  } catch (e) {
    console.warn("Firebase getHairCareHeroes error:", e);
  }
  return [];
}

/**
 * Homepage: Skincare Bestsellers strictly from Firestore
 */
export async function getSkincareBestsellers(): Promise<Product[]> {
  try {
    const prods = await fetchProductsByCategoryFromFirebase("skincare");
    const best = prods.filter((p) => p.isSkincareBestseller || p.isBestseller || p.isFeatured);
    if (best.length > 0) return best.slice(0, 8);
    if (prods.length > 0) return prods.slice(0, 8);
  } catch (e) {
    console.warn("Firebase getSkincareBestsellers error:", e);
  }
  return [];
}

/**
 * Homepage: Machineries & Tools strictly from Firestore
 */
export async function getMachineries(): Promise<Product[]> {
  try {
    const prods = await fetchProductsByCategoryFromFirebase("machineries");
    if (prods.length > 0) return prods.slice(0, 8);
  } catch (e) {
    console.warn("Firebase getMachineries error:", e);
  }
  return [];
}

/**
 * Homepage: Deals of the Day strictly from Firestore
 */
export async function getDealsOfTheDay(): Promise<Product[]> {
  try {
    const all = await fetchAllProductsFromFirebase();
    const deals = all.filter((p) => p.isDealOfTheDay || (p.discountPercent && p.discountPercent >= 15));
    if (deals.length > 0) return deals.slice(0, 8);
    if (all.length > 0) return all.slice(0, 8);
  } catch (e) {
    console.warn("Firebase getDealsOfTheDay error:", e);
  }
  return [];
}

/**
 * Blog Posts
 */
export async function getBlogPosts(): Promise<BlogPost[]> {
  return BLOG_POSTS_DATA.map((b, i) => ({
    id: i + 1,
    ...b,
    publishedAt: new Date(),
  }));
}

export async function getBlogPostBySlug(slug: string): Promise<BlogPost | null> {
  const found = BLOG_POSTS_DATA.find((b) => b.slug === slug);
  if (found) {
    return { id: 1, ...found, publishedAt: new Date() };
  }
  return null;
}

/**
 * Coupons validation
 */
export async function validateCoupon(code: string, subtotal: number): Promise<{
  valid: boolean;
  discount: number;
  message: string;
  coupon?: Coupon;
}> {
  const normalized = code.trim().toUpperCase();
  const fallback = COUPONS_DATA.find((c) => c.code === normalized);
  if (fallback) {
    if (subtotal < fallback.minOrderValue) {
      return {
        valid: false,
        discount: 0,
        message: `Minimum order value for ${fallback.code} is ₹${fallback.minOrderValue}`,
      };
    }
    let discount = 0;
    if (fallback.discountType === "percentage") {
      discount = Math.min(Math.round((subtotal * fallback.discountValue) / 100), fallback.maxDiscount);
    } else {
      discount = Math.min(fallback.discountValue, subtotal);
    }
    return {
      valid: true,
      discount,
      message: `Coupon ${fallback.code} applied! You saved ₹${discount}`,
    };
  }

  return { valid: false, discount: 0, message: "Invalid coupon code." };
}
