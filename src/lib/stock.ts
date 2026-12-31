type StockData = {
  stock?: unknown;
  quantity?: unknown;
  stockQuantity?: unknown;
  stock_quantity?: unknown;
  inStock?: unknown;
  stockStatus?: unknown;
  stock_status?: unknown;
  status?: unknown;
};

export function stockCount(data: StockData): number | null {
  const raw = data.stock ?? data.stockQuantity ?? data.stock_quantity ?? data.quantity;
  if (typeof raw !== "number" && (typeof raw !== "string" || !raw.trim())) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.max(0, value) : null;
}

function explicitAvailability(data: StockData): boolean | null {
  const status = String(data.stockStatus ?? data.stock_status ?? data.status ?? "").toLowerCase().replace(/[\s_-]+/g, "");
  // The inventory admin's selected status is authoritative. Imported quantities
  // may be negative even while the admin explicitly offers the item for sale.
  if (["outofstock", "soldout"].includes(status)) return false;
  if (status === "instock") return true;
  if (typeof data.inStock === "boolean") return data.inStock;
  return null;
}

export function explicitlyUnavailable(data: StockData): boolean {
  return explicitAvailability(data) === false;
}

export function stockAvailable(data: StockData, fallback = true): boolean {
  const explicit = explicitAvailability(data);
  if (explicit !== null) return explicit;
  // Match the inventory dashboard: missing stockStatus means available.
  // Quantity is bookkeeping, not a sale-status switch (legacy imports can
  // have zero/negative quantities). Keep stockCount for displaying counts only.
  return fallback;
}

export function productStockAvailable(data: StockData, variants?: StockData[] | null, fallback = true): boolean {
  const available = stockAvailable(data, fallback);
  if (explicitlyUnavailable(data)) return false;
  return variants?.length ? variants.some(variant => stockAvailable(variant, available)) : available;
}
