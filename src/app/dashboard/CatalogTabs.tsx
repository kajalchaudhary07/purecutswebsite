"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  EyeOff,
  Image as ImageIcon,
  Plus,
  Search,
  Star,
  Tag,
  Trash2,
} from "lucide-react";

export type CatalogProduct = {
  id: string;
  name: string;
  brand: string;
  category: string;
  slug: string;
  image: string;
  customerPrice: number;
  salonPunePrice: number;
  salonOutsidePunePrice: number;
  stock: number;
  inStock: boolean;
};

export type CatalogCoupon = {
  code: string;
  discountType: "percentage" | "flat";
  discountValue: number;
  minOrderValue: number;
  maxDiscount: number;
  description: string;
  isActive: boolean;
  source: string;
};

export type CatalogBanner = {
  id: string;
  title: string;
  image: string;
  mediaType: string;
  link: string;
  active: boolean;
  createdAt: string;
};

export type CatalogReview = {
  id: string;
  productId: string;
  productName: string;
  userName: string;
  rating: number;
  title: string;
  comment: string;
  status: string;
  createdAt: string;
};

const FALLBACK_IMG =
  "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=200&q=80";

export function ProductsTabPanel({
  products,
  onReload,
  notify,
}: {
  products: CatalogProduct[];
  onReload: () => Promise<void>;
  notify: (msg: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        customerPrice: number;
        salonPunePrice: number;
        salonOutsidePunePrice: number;
        stock: number;
      }
    >
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const q = search.trim().toLowerCase();
  const filtered = products
    .filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    )
    .slice(0, 80);

  const getDraft = (p: CatalogProduct) =>
    drafts[p.id] ?? {
      customerPrice: p.customerPrice,
      salonPunePrice: p.salonPunePrice,
      salonOutsidePunePrice: p.salonOutsidePunePrice,
      stock: p.stock,
    };

  const handleSave = async (p: CatalogProduct) => {
    const d = getDraft(p);
    setSavingId(p.id);
    try {
      const res = await fetch("/api/dashboard/catalog", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          resource: "product",
          id: p.id,
          ...d,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update product.");
      }
      notify(`Saved pricing & stock for "${p.name.slice(0, 24)}"`);
      await onReload();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products by name, brand, or category..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#795BCB]"
          />
        </div>
        <span className="text-xs text-slate-500">
          Showing <strong>{filtered.length}</strong> of {products.length}{" "}
          products
        </span>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
              <tr>
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-3 text-center">Customer ₹</th>
                <th className="py-3 px-3 text-center">Pune Salon ₹</th>
                <th className="py-3 px-3 text-center">Outstation ₹</th>
                <th className="py-3 px-3 text-center">Stock</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => {
                const d = getDraft(p);
                return (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={p.image || FALLBACK_IMG}
                          alt={p.name}
                          className="w-10 h-10 object-contain rounded-lg border border-slate-200 bg-white p-0.5 shrink-0"
                        />
                        <div className="min-w-0 max-w-xs">
                          <p className="font-bold text-slate-900 truncate">
                            {p.name}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {p.brand} • {p.category}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <input
                        type="number"
                        value={d.customerPrice}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [p.id]: {
                              ...d,
                              customerPrice: Number(e.target.value),
                            },
                          }))
                        }
                        className="w-20 px-2 py-1.5 text-center border border-slate-200 rounded-lg font-bold"
                      />
                    </td>
                    <td className="py-3 px-3 text-center">
                      <input
                        type="number"
                        value={d.salonPunePrice}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [p.id]: {
                              ...d,
                              salonPunePrice: Number(e.target.value),
                            },
                          }))
                        }
                        className="w-20 px-2 py-1.5 text-center border border-purple-200 bg-purple-50/40 rounded-lg font-bold text-[#795BCB]"
                      />
                    </td>
                    <td className="py-3 px-3 text-center">
                      <input
                        type="number"
                        value={d.salonOutsidePunePrice}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [p.id]: {
                              ...d,
                              salonOutsidePunePrice: Number(e.target.value),
                            },
                          }))
                        }
                        className="w-20 px-2 py-1.5 text-center border border-indigo-200 bg-indigo-50/40 rounded-lg font-bold text-indigo-800"
                      />
                    </td>
                    <td className="py-3 px-3 text-center">
                      <input
                        type="number"
                        value={d.stock}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [p.id]: { ...d, stock: Number(e.target.value) },
                          }))
                        }
                        className="w-16 px-2 py-1.5 text-center border border-slate-200 rounded-lg font-semibold"
                      />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        disabled={savingId === p.id}
                        onClick={() => void handleSave(p)}
                        className="px-3 py-1.5 bg-[#795BCB] hover:bg-[#6246B0] text-white font-bold rounded-lg text-[11px] disabled:opacity-50 cursor-pointer"
                      >
                        {savingId === p.id ? "Saving..." : "Save"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function CouponsTabPanel({
  coupons,
  onReload,
  notify,
}: {
  coupons: CatalogCoupon[];
  onReload: () => Promise<void>;
  notify: (msg: string) => void;
}) {
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState<"percentage" | "flat">(
    "percentage",
  );
  const [discountValue, setDiscountValue] = useState("10");
  const [minOrderValue, setMinOrderValue] = useState("499");
  const [maxDiscount, setMaxDiscount] = useState("300");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/dashboard/catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          resource: "coupon",
          code,
          discountType,
          discountValue: Number(discountValue),
          minOrderValue: Number(minOrderValue),
          maxDiscount: Number(maxDiscount),
          description,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to save coupon.");
      }
      setCode("");
      setDescription("");
      notify(`Coupon ${data.coupon.code} saved!`);
      await onReload();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Error saving coupon.");
    } finally {
      setSaving(false);
    }
  };

  const toggleCoupon = async (c: CatalogCoupon) => {
    try {
    const res = await fetch("/api/dashboard/catalog", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        resource: "coupon",
        id: c.code,
        coupon: c,
        isActive: !c.isActive,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || "Failed to update coupon.");
    notify(`Coupon ${c.code} ${!c.isActive ? "activated" : "paused"}.`);
    await onReload();
    } catch (err) { notify(err instanceof Error ? err.message : "Failed to update coupon."); }
  };

  const deleteCoupon = async (c: CatalogCoupon) => {
    try {
    const res = await fetch(
      `/api/dashboard/catalog?resource=coupon&id=${encodeURIComponent(c.code)}`,
      { method: "DELETE", credentials: "include" },
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || "Failed to delete coupon.");
    notify(`Deleted coupon ${c.code}.`);
    await onReload();
    } catch (err) { notify(err instanceof Error ? err.message : "Failed to delete coupon."); }
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleCreate}
        className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4 text-xs"
      >
        <div className="flex items-center gap-2 font-black text-slate-900 text-sm">
          <Tag className="w-4 h-4 text-[#795BCB]" />
          <span>Create or Update Promo Coupon</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <input
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Code (e.g. FESTIVE15)"
            className="px-3 py-2 border border-slate-300 rounded-xl font-bold uppercase"
          />
          <select
            value={discountType}
            onChange={(e) =>
              setDiscountType(
                e.target.value === "flat" ? "flat" : "percentage",
              )
            }
            className="px-3 py-2 border border-slate-300 rounded-xl bg-white font-semibold"
          >
            <option value="percentage">Percentage (%)</option>
            <option value="flat">Flat (₹)</option>
          </select>
          <input
            type="number"
            required
            value={discountValue}
            onChange={(e) => setDiscountValue(e.target.value)}
            placeholder="Value"
            className="px-3 py-2 border border-slate-300 rounded-xl"
          />
          <input
            type="number"
            value={minOrderValue}
            onChange={(e) => setMinOrderValue(e.target.value)}
            placeholder="Min Order ₹"
            className="px-3 py-2 border border-slate-300 rounded-xl"
          />
          <input
            type="number"
            value={maxDiscount}
            onChange={(e) => setMaxDiscount(e.target.value)}
            placeholder="Max Discount ₹"
            className="px-3 py-2 border border-slate-300 rounded-xl"
          />
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 bg-[#795BCB] hover:bg-[#6246B0] text-white font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? "Saving..." : "Save Coupon"}</span>
          </button>
        </div>

        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Optional description (e.g. 15% off on all orders above ₹999)"
          className="w-full px-3 py-2 border border-slate-300 rounded-xl"
        />
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {coupons.map((c) => (
          <div
            key={c.code}
            className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3 text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-base font-black text-[#795BCB] font-mono">
                  {c.code}
                </span>
                <p className="text-[11px] text-slate-400">
                  {c.source === "firebase" ? "Firebase Custom" : "Built-in"}
                </p>
              </div>
              <span
                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                  c.isActive
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-200 text-slate-600"
                }`}
              >
                {c.isActive ? "Active" : "Paused"}
              </span>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl space-y-1 text-slate-700">
              <p>
                Discount:{" "}
                <strong>
                  {c.discountType === "percentage"
                    ? `${c.discountValue}%`
                    : `₹${c.discountValue}`}
                </strong>
                {c.maxDiscount > 0 && c.discountType === "percentage"
                  ? ` (Max ₹${c.maxDiscount})`
                  : ""}
              </p>
              <p>
                Min Order: <strong>₹{c.minOrderValue}</strong>
              </p>
              {c.description && (
                <p className="text-slate-500">{c.description}</p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void toggleCoupon(c)}
                className="flex-1 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
              >
                {c.isActive ? "Pause" : "Activate"}
              </button>
                <button
                  type="button"
                  onClick={() => void deleteCoupon(c)}
                  className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                  title="Delete coupon"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BannersTabPanel({
  banners,
  onReload,
  notify,
}: {
  banners: CatalogBanner[];
  onReload: () => Promise<void>;
  notify: (msg: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [image, setImage] = useState("");
  const [link, setLink] = useState("/category/all");
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!image.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/dashboard/catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          resource: "banner",
          title,
          image,
          link,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to add banner.");
      }
      setTitle("");
      setImage("");
      notify("Banner added to Firebase!");
      await onReload();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to add banner.");
    } finally {
      setSaving(false);
    }
  };

  const toggleBanner = async (b: CatalogBanner) => {
    await fetch("/api/dashboard/catalog", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        resource: "banner",
        id: b.id,
        active: !b.active,
      }),
    });
    notify(`Banner ${!b.active ? "activated" : "hidden"}.`);
    await onReload();
  };

  const deleteBanner = async (b: CatalogBanner) => {
    await fetch(
      `/api/dashboard/catalog?resource=banner&id=${encodeURIComponent(b.id)}`,
      { method: "DELETE", credentials: "include" },
    );
    notify("Banner deleted.");
    await onReload();
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleAdd}
        className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3 text-xs"
      >
        <div className="flex items-center gap-2 font-black text-slate-900 text-sm">
          <ImageIcon className="w-4 h-4 text-[#795BCB]" />
          <span>Add Promotional Banner (Firebase `banners`)</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Banner Title (e.g. Streax Festive Offer)"
            className="md:col-span-3 px-3 py-2 border border-slate-300 rounded-xl"
          />
          <input
            type="url"
            required
            value={image}
            onChange={(e) => setImage(e.target.value)}
            placeholder="Banner Image URL (https://...)"
            className="md:col-span-5 px-3 py-2 border border-slate-300 rounded-xl"
          />
          <input
            type="text"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="Target link (/category/haircare)"
            className="md:col-span-2 px-3 py-2 border border-slate-300 rounded-xl"
          />
          <button
            type="submit"
            disabled={saving}
            className="md:col-span-2 px-4 py-2 bg-[#795BCB] hover:bg-[#6246B0] text-white font-bold rounded-xl cursor-pointer"
          >
            {saving ? "Adding..." : "+ Add Banner"}
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {banners.map((b) => (
          <div
            key={b.id}
            className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs text-xs"
          >
            <div className="aspect-[16/5] max-h-36 bg-slate-100 relative overflow-hidden">
              {b.image ? (
                <img
                  src={b.image}
                  alt={b.title || "Banner"}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-400">
                  No image URL
                </div>
              )}
              <span
                className={`absolute top-3 right-3 text-[10px] font-bold px-2.5 py-1 rounded-full ${
                  b.active
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-800 text-slate-200"
                }`}
              >
                {b.active ? "Active" : "Paused"}
              </span>
            </div>

            <div className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold text-slate-900 truncate">
                  {b.title || "Untitled Banner"}
                </p>
                <p className="text-[11px] text-slate-400 truncate">
                  Link: {b.link || "—"}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void toggleBanner(b)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-50 font-bold cursor-pointer"
                >
                  {b.active ? "Pause" : "Activate"}
                </button>
                <button
                  type="button"
                  onClick={() => void deleteBanner(b)}
                  className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                  title="Delete banner"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReviewsTabPanel({
  reviews,
  onReload,
  notify,
}: {
  reviews: CatalogReview[];
  onReload: () => Promise<void>;
  notify: (msg: string) => void;
}) {
  const toggleReview = async (r: CatalogReview) => {
    const nextStatus = r.status === "approved" ? "hidden" : "approved";
    await fetch("/api/dashboard/catalog", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        resource: "review",
        id: r.id,
        status: nextStatus,
      }),
    });
    notify(`Review marked ${nextStatus}.`);
    await onReload();
  };

  const deleteReview = async (r: CatalogReview) => {
    await fetch(
      `/api/dashboard/catalog?resource=review&id=${encodeURIComponent(r.id)}`,
      { method: "DELETE", credentials: "include" },
    );
    notify("Review deleted.");
    await onReload();
  };

  return (
    <div className="space-y-4">
      {reviews.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center border border-slate-200 text-xs text-slate-500">
          No product reviews submitted yet in <code>web_reviews</code>.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {reviews.map((r) => (
            <div
              key={r.id}
              className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3 text-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-slate-900">{r.userName}</p>
                  <p className="text-[11px] text-slate-400">
                    {r.productName || `Product ID: ${r.productId}`}
                  </p>
                </div>
                <div className="flex items-center gap-1 text-amber-500 font-bold">
                  <Star className="w-4 h-4 fill-amber-400" />
                  <span>{r.rating}/5</span>
                </div>
              </div>

              {r.title && (
                <p className="font-bold text-slate-800">{r.title}</p>
              )}
              <p className="text-slate-600 leading-relaxed">{r.comment}</p>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span
                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                    r.status === "approved"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {r.status}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void toggleReview(r)}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-50 font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {r.status === "approved" ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Hide</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Approve</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteReview(r)}
                    className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                    title="Delete review"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
