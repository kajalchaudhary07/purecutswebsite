import type { MetadataRoute } from "next";
import { getBlogPosts, getCategories } from "@/lib/products";
import { fetchAllProductsFromFirebase } from "@/lib/firebaseProducts";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = "https://purecuts.in";
  const [products, categories, posts] = await Promise.all([
    fetchAllProductsFromFirebase().catch(() => []),
    getCategories().catch(() => []),
    getBlogPosts().catch(() => []),
  ]);
  const paths = new Set([
    "/", "/category/all", "/brands", "/blog", "/about-us", "/contact-us",
    "/privacy-policy", "/shipping-policy", "/refund-policy", "/terms",
    ...products.filter((p) => p.slug).map((p) => `/product/${encodeURIComponent(p.slug)}`),
    ...categories.filter((c) => c.slug).map((c) => `/category/${encodeURIComponent(c.slug)}`),
    ...posts.filter((p) => p.slug).map((p) => `/blog/${encodeURIComponent(p.slug)}`),
  ]);
  return Array.from(paths, (path) => ({ url: `${base}${path}` }));
}
