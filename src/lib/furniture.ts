export function isFurniture(product: { category?: string | null; categorySlug?: string | null }): boolean {
  return [product.category, product.categorySlug].some((value) => /furniture/i.test(value || ""));
}
