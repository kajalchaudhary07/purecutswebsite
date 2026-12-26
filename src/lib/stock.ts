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

export function explicitlyUnavailable(data: StockData): boolean {
  const status = String(data.stockStatus ?? data.stock_status ?? data.status ?? "").toLowerCase().replace(/[\s_-]+/g, "");
  return data.inStock === false || ["outofstock", "soldout"].includes(status);
}

export function stockAvailable(data: StockData, fallback = true): boolean {
  const status = String(data.stockStatus ?? data.stock_status ?? data.status ?? "").toLowerCase().replace(/[\s_-]+/g, "");
  if (explicitlyUnavailable(data)) return false;
  const count = stockCount(data);
  if (count !== null) return count > 0;
  if (data.inStock === true || status === "instock") return true;
  return fallback;
}
