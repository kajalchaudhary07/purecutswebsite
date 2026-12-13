"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useStore } from "@/context/StoreContext";
import { useAuth } from "@/context/AuthContext";
import { validateGstinMath } from "@/lib/businessVerification";
import {
  User,
  Package,
  Heart,
  Building2,
  MapPin,
  Phone,
  Mail,
  ShieldCheck,
  CheckCircle2,
  Save,
  Loader2,
  Sparkles,
} from "lucide-react";

export default function AccountPage() {
  const { pincode: storePincode, deliveryCity, setPincode, showToast } = useStore();
  const { profile: authProfile, saveSalonProfile } = useAuth();

  const [isSaving, setIsSaving] = useState(false);
  const [isLookingUpPin, setIsLookingUpPin] = useState(false);
  const [gstVerifyMsg, setGstVerifyMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const handleVerifyAccountGst = async () => {
    const clean = (profile.gstin || "").trim().toUpperCase();
    if (!clean) {
      setGstVerifyMsg({ ok: false, text: "Enter a 15-character GSTIN first." });
      return;
    }
    try {
      const res = await fetch("/api/verify-business", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          gstNumber: clean,
          salonName: profile.salonName,
          phone: profile.phone,
          source: "account",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setGstVerifyMsg({
          ok: false,
          text: data.error || "Invalid GSTIN checksum or format.",
        });
        return;
      }
      setGstVerifyMsg({
        ok: true,
        text: data.message || "GSTIN verified mathematically.",
      });
    } catch {
      setGstVerifyMsg({ ok: false, text: "Verification request failed." });
    }
  };

  // Form State initialized from empty profile (never fake demo data)
  const [profile, setProfile] = useState({
    name: "",
    phone: "",
    email: "",
    salonName: "",
    gstin: "",
    address: "",
    city: "Pune",
    state: "Maharashtra",
    pincode: storePincode || "",
  });
  const [hasSession, setHasSession] = useState(true);

  // Sync profile when authProfile or cached localStorage loads
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      let localUser: any = null;
      try {
        const raw = localStorage.getItem("purecuts_user") || localStorage.getItem("purecuts_auth_profile");
        if (raw) localUser = JSON.parse(raw);
      } catch {}

      const source = authProfile || localUser;
      if (source) {
        setHasSession(true);
        const details = source.salonDetails || {};
        setProfile({
          name: source.name || "",
          phone: source.phone || "",
          email: source.email || "",
          salonName: details.salonName || source.salonName || "",
          gstin: details.gstin || source.gstNumber || source.gstin || "",
          address: details.address || source.address || source.addressLine || "",
          city: details.city || source.city || "Pune",
          state: details.state || source.state || "Maharashtra",
          pincode: details.pincode || source.pincode || storePincode || "",
        });
      } else {
        setHasSession(false);
      }
    });
    return () => {
      active = false;
    };
  }, [authProfile, storePincode]);

  // Handle Pincode Auto-lookup when user types 6 digits
  const handlePincodeChange = async (newPin: string) => {
    const cleanPin = newPin.replace(/\D/g, "").slice(0, 6);
    setProfile((prev) => ({ ...prev, pincode: cleanPin }));

    if (cleanPin.length === 6) {
      setIsLookingUpPin(true);
      try {
        const res = await fetch(`/api/location/pincode?pin=${cleanPin}`);
        const data = await res.json().catch(() => ({}));
        if (data?.success && data?.data) {
          const detectedCity = data.data.city || data.data.district || "Pune";
          const detectedState = data.data.state || "Maharashtra";
          setProfile((prev) => ({
            ...prev,
            city: detectedCity,
            state: detectedState,
          }));
        }
      } catch (err) {
        console.warn("Pincode lookup error:", err);
      } finally {
        setIsLookingUpPin(false);
      }
    }
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const name = (profile.name || "").trim();
    const phone = (profile.phone || "").trim().replace(/\D/g, "");
    const email = (profile.email || "").trim();
    const pincodeValue = (profile.pincode || storePincode || "411001").trim().replace(/\D/g, "");
    const gstin = (profile.gstin || "").trim().toUpperCase();
    const address = (profile.address || "").trim();
    const city = (profile.city || "Pune").trim();
    const state = (profile.state || "Maharashtra").trim();
    const salonName = (profile.salonName || "").trim();

    if (!name) {
      showToast?.("Please enter your full name.");
      return;
    }

    if (phone && phone.length !== 10) {
      showToast?.("Phone number must contain exactly 10 digits.");
      return;
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast?.("Please enter a valid email address.");
      return;
    }

    if (gstin) {
      const gstCheck = validateGstinMath(gstin);
      if (!gstCheck.valid) {
        showToast?.(gstCheck.error || "Please enter a valid 15-character GSTIN.");
        return;
      }
    }

    if (!pincodeValue || pincodeValue.length !== 6) {
      showToast?.("Delivery pincode must contain exactly 6 digits.");
      return;
    }

    if (!address) {
      showToast?.("Please enter your street address.");
      return;
    }

    try {
      setIsSaving(true);

      const isPune = pincodeValue.startsWith("411") || pincodeValue.startsWith("412") || city.toLowerCase().includes("pune");

      const profilePayload = {
        name,
        phone,
        email,
        salonDetails: {
          salonName: salonName || name,
          gstin,
          address,
          city,
          state,
          pincode: pincodeValue,
          region: isPune ? ("pune" as const) : ("outside-pune" as const),
          isVerified: true,
        },
      };

      // 1. Save to AuthContext / Firestore
      if (saveSalonProfile) {
        await saveSalonProfile(profilePayload);
      }

      // 2. Save directly to localStorage for instant persistence
      try {
        const existing = localStorage.getItem("purecuts_user");
        const parsed = existing ? JSON.parse(existing) : {};
        const updated = {
          ...parsed,
          name,
          phone,
          email,
          salonName,
          gstin,
          address,
          city,
          state,
          pincode: pincodeValue,
          region: isPune ? "pune" : "outside-pune",
          salonDetails: profilePayload.salonDetails,
        };
        localStorage.setItem("purecuts_user", JSON.stringify(updated));
        localStorage.setItem("purecuts_auth_profile", JSON.stringify(updated));
        localStorage.setItem("purecuts_pincode", pincodeValue);
      } catch {}

      // 3. Update Store context
      setPincode(pincodeValue, city);

      // 4. Update local state
      setProfile((prev) => ({
        ...prev,
        name,
        phone,
        email,
        pincode: pincodeValue,
        gstin,
        address,
        city,
        state,
        salonName,
      }));

      // Notify other components
      window.dispatchEvent(new Event("purecuts-auth-change"));
      window.dispatchEvent(new CustomEvent("purecuts-auth-changed"));

      showToast?.("✓ Profile & billing address saved successfully!");
    } catch (err: any) {
      console.error("Save profile error:", err);
      showToast?.(err?.message || "Failed to save profile. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const displayName = profile.name || authProfile?.name || "PureCuts User";
  const avatarLetter = (displayName[0] || "P").toUpperCase();
  const isSalonAccount = authProfile?.accountType === "salon_owner";

  if (!hasSession) {
    return (
      <main className="min-h-[70vh] bg-slate-100/60 py-14 px-4 flex items-center justify-center">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-slate-200 shadow-sm text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-purple-100 text-[#795BCB] flex items-center justify-center mx-auto">
            <User className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-black text-slate-900">Sign in to your account</h1>
          <p className="text-xs text-slate-500">
            Please sign in with your mobile number to view and manage your PureCuts profile, orders, and salon details.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <Link
              href="/login"
              className="flex-1 py-3 px-4 bg-[#795BCB] hover:bg-[#6246B0] text-white font-bold text-xs rounded-xl transition"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="flex-1 py-3 px-4 border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl transition"
            >
              Create Account
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100/60 py-8 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-slate-500">
          <Link href="/" className="hover:text-purple-700 font-medium transition">
            Home
          </Link>
          <span>/</span>
          <span className="text-slate-800 font-bold">Salon Account Profile</span>
        </nav>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Left Menu Sidebar (4 cols) */}
          <div className="md:col-span-4 bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
              <div className="w-14 h-14 rounded-2xl bg-[#9A37D8] text-white font-black text-xl flex items-center justify-center shadow-md shadow-purple-500/20">
                {avatarLetter}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-black text-slate-900 truncate">
                  {displayName}
                </h2>
                <span className="text-[11px] text-white bg-[#9A37D8] font-bold px-2 py-0.5 rounded-full inline-block mt-0.5">
                  {isSalonAccount ? "Verified Salon Member" : "Customer Account"}
                </span>
              </div>
            </div>

            <nav className="space-y-1 text-xs">
              <Link
                href="/account"
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[#9A37D8] text-white font-bold border border-white shadow-xs"
              >
                <User className="w-4 h-4 text-white" /> My Profile & Salon Details
              </Link>
              <Link
                href="/account/orders"
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-slate-700 hover:bg-slate-50 font-semibold transition"
              >
                <Package className="w-4 h-4 text-slate-400" /> Orders & Shipments
              </Link>
              <Link
                href="/wishlist"
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-slate-700 hover:bg-slate-50 font-semibold transition"
              >
                <Heart className="w-4 h-4 text-slate-400" /> Saved Wishlist
              </Link>
            </nav>
          </div>

          {/* Right Form (8 cols) */}
          <div className="md:col-span-8 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
            <div>
              <h1 className="text-xl font-black text-slate-900 tracking-tight">
                Salon Profile & Billing Address
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Saved details will be prefilled automatically during your next checkout.
              </p>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              {/* Row 1: Full Name & Phone Number */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={profile.name}
                    onChange={(e) =>
                      setProfile({ ...profile, name: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-medium focus:outline-none focus:ring-2 focus:ring-[#795BCB]/25 focus:border-[#795BCB] transition"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={profile.phone}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        phone: e.target.value.replace(/\D/g, "").slice(0, 10),
                      })
                    }
                    placeholder="10-digit mobile number"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-medium focus:outline-none focus:ring-2 focus:ring-[#795BCB]/25 focus:border-[#795BCB] transition"
                  />
                </div>
              </div>

              {/* Row 2: Email Address & Salon / Business Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Email Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={profile.email}
                    onChange={(e) =>
                      setProfile({ ...profile, email: e.target.value })
                    }
                    placeholder="example@gmail.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-medium focus:outline-none focus:ring-2 focus:ring-[#795BCB]/25 focus:border-[#795BCB] transition"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Salon / Business Name
                  </label>
                  <input
                    type="text"
                    value={profile.salonName}
                    onChange={(e) =>
                      setProfile({ ...profile, salonName: e.target.value })
                    }
                    placeholder="e.g. Aura Hair Studio (optional for retail)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-medium focus:outline-none focus:ring-2 focus:ring-[#795BCB]/25 focus:border-[#795BCB] transition"
                  />
                </div>
              </div>

              {/* Row 3: Street Address */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Street Address <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={profile.address}
                  onChange={(e) =>
                    setProfile({ ...profile, address: e.target.value })
                  }
                  placeholder="Shop / House No., Building Name, Street, Locality"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-medium focus:outline-none focus:ring-2 focus:ring-[#795BCB]/25 focus:border-[#795BCB] transition"
                />
              </div>

              {/* Row 4: Delivery Pincode, City & State (Restored & Live API enabled) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-bold text-slate-700">
                      Delivery Pincode <span className="text-rose-500">*</span>
                    </label>
                    {isLookingUpPin && (
                      <Loader2 className="w-3 h-3 text-[#795BCB] animate-spin" />
                    )}
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={profile.pincode}
                    onChange={(e) => handlePincodeChange(e.target.value)}
                    placeholder="6-digit PIN"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold text-purple-900 focus:outline-none focus:ring-2 focus:ring-[#795BCB]/25 focus:border-[#795BCB] transition"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    City <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={profile.city}
                    onChange={(e) =>
                      setProfile({ ...profile, city: e.target.value })
                    }
                    placeholder="City"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-medium focus:outline-none focus:ring-2 focus:ring-[#795BCB]/25 focus:border-[#795BCB] transition"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    State <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={profile.state}
                    onChange={(e) =>
                      setProfile({ ...profile, state: e.target.value })
                    }
                    placeholder="State"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-medium focus:outline-none focus:ring-2 focus:ring-[#795BCB]/25 focus:border-[#795BCB] transition"
                  />
                </div>
              </div>

              {/* Row 5: GSTIN (Optional) */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  GSTIN <span className="text-slate-400 font-normal">(Optional, verified via GSTIN checksum)</span>
                </label>
                <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                  <input
                    type="text"
                    maxLength={15}
                    value={profile.gstin}
                    onChange={(e) => {
                      setGstVerifyMsg(null);
                      setProfile({
                        ...profile,
                        gstin: e.target.value
                          .replace(/[^a-zA-Z0-9]/g, "")
                          .toUpperCase()
                          .slice(0, 15),
                      });
                    }}
                    placeholder="e.g. 27AAACP1234F1Z2"
                    className="w-full sm:w-1/2 px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold uppercase focus:outline-none focus:ring-2 focus:ring-[#795BCB]/25 focus:border-[#795BCB] transition"
                  />
                  <button
                    type="button"
                    onClick={() => void handleVerifyAccountGst()}
                    className="px-4 py-2.5 bg-[#795BCB] hover:bg-[#6246B0] text-white font-bold rounded-xl text-xs transition shrink-0 cursor-pointer"
                  >
                    Verify GSTIN
                  </button>
                </div>
                {gstVerifyMsg && (
                  <p
                    className={`mt-1.5 text-[11px] font-semibold ${
                      gstVerifyMsg.ok ? "text-emerald-700" : "text-rose-600"
                    }`}
                  >
                    {gstVerifyMsg.ok ? "✓ " : "✕ "}
                    {gstVerifyMsg.text}
                  </p>
                )}
              </div>

              {/* Submit Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-6 py-3 bg-slate-900 hover:bg-black text-white font-bold rounded-xl transition flex items-center gap-2 shadow-sm hover:shadow-md cursor-pointer disabled:opacity-70"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Saving details...
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" /> Save Profile Details
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </main>
  );
}
