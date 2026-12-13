"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import { UserProfile } from "@/lib/types";

interface AuthContextType {
  firebaseUser: null;
  profile: UserProfile | null;
  isLoading: boolean;
  isSalonOwner: boolean;
  salonRegion: "pune" | "outside-pune";
  loginWithEmail: (
    email: string,
    pass: string,
  ) => Promise<{ success: boolean; user?: UserProfile; error?: string }>;
  saveSalonProfile: (
    profileData: Partial<UserProfile>,
  ) => Promise<{ success: boolean; error?: string }>;
  setSessionUser: (user: any | null) => void;
  logout: () => Promise<void>;
  setDemoUser: (profile: UserProfile | null) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const LOCAL_STORAGE_KEY = "purecuts_auth_profile";

function mapCachedToProfile(parsed: any): UserProfile {
  const isPune =
    parsed.region === "pune" ||
    parsed.pincode?.startsWith("411") ||
    (parsed.city && String(parsed.city).toLowerCase().includes("pune"));

  return {
    uid: parsed.uid || parsed.id || "web-user",
    name: parsed.name,
    phone: parsed.phone,
    email: parsed.email,
    accountType:
      parsed.accountType === "salon_owner" ? "salon_owner" : "local_customer",
    salonDetails: {
      salonName: parsed.salonName || parsed.salonDetails?.salonName,
      gstin:
        parsed.gstNumber || parsed.gstin || parsed.salonDetails?.gstin || "",
      udyamNumber:
        parsed.udyamNumber || parsed.salonDetails?.udyamNumber || "",
      address:
        parsed.address ||
        parsed.addressLine ||
        parsed.salonDetails?.address ||
        "",
      city: parsed.city || parsed.salonDetails?.city || "",
      state: parsed.state || parsed.salonDetails?.state || "",
      pincode: parsed.pincode || parsed.salonDetails?.pincode || "",
      region: parsed.region || (isPune ? "pune" : "outside-pune"),
      isVerified: true,
    },
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const updateProfileLocally = (newProfile: any | null) => {
    try {
      if (newProfile) {
        const mapped = mapCachedToProfile(newProfile);
        setProfile(mapped);
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(newProfile));
        localStorage.setItem("purecuts_user", JSON.stringify(newProfile));
        if (newProfile.phone) {
          localStorage.setItem(
            "purecuts_customer_phone",
            String(newProfile.phone),
          );
        }
        if (newProfile.pincode) {
          localStorage.setItem("purecuts_pincode", String(newProfile.pincode));
        }
      } else {
        setProfile(null);
        localStorage.removeItem(LOCAL_STORAGE_KEY);
        localStorage.removeItem("purecuts_user");
        localStorage.removeItem("purecuts_customer_phone");
        localStorage.removeItem("purecuts_salon_profile");
      }
      window.dispatchEvent(new Event("purecuts-auth-change"));
      window.dispatchEvent(new CustomEvent("purecuts-auth-changed"));
    } catch {
      setProfile(newProfile ? mapCachedToProfile(newProfile) : null);
    }
  };

  useEffect(() => {
    let active = true;

    const loadCached = () => {
      if (!active) return;
      try {
        const cached =
          localStorage.getItem(LOCAL_STORAGE_KEY) ||
          localStorage.getItem("purecuts_user");
        if (cached) {
          setProfile(mapCachedToProfile(JSON.parse(cached)));
        } else {
          setProfile(null);
        }
      } catch {
        setProfile(null);
      }
    };

    const initAuth = async () => {
      loadCached();
      try {
        const res = await fetch("/api/auth/me", { credentials: "include" });
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (res.ok && data?.user) {
          updateProfileLocally(data.user);
        }
      } catch {
        // Keep cached local session if network check fails
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void initAuth();

    window.addEventListener("purecuts-auth-change", loadCached);
    window.addEventListener("purecuts-auth-changed", loadCached);

    return () => {
      active = false;
      window.removeEventListener("purecuts-auth-change", loadCached);
      window.removeEventListener("purecuts-auth-changed", loadCached);
    };
  }, []);

  const loginWithEmail = async (email: string, password: string) => {
    try {
      setIsLoading(true);
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.user) {
        return {
          success: false,
          error: data?.error || "Invalid email or password.",
        };
      }

      updateProfileLocally(data.user);
      return { success: true, user: mapCachedToProfile(data.user) };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || "Unable to sign in. Please try again.",
      };
    } finally {
      setIsLoading(false);
    }
  };

  const saveSalonProfile = async (profileData: Partial<UserProfile>) => {
    try {
      const merged: UserProfile = {
        ...(profile || { uid: "web-user", accountType: "local_customer" }),
        ...profileData,
      };

      const res = await fetch("/api/account/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(profileData),
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data?.user) {
          updateProfileLocally(data.user);
          return { success: true };
        }
      }

      updateProfileLocally(merged);
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || "Failed to save profile.",
      };
    }
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } catch (err) {
      console.error("Logout error:", err);
    } finally {
      updateProfileLocally(null);
    }
  };

  const isSalonOwner = profile?.accountType === "salon_owner";
  const salonRegion = profile?.salonDetails?.region || "pune";

  return (
    <AuthContext.Provider
      value={{
        firebaseUser: null,
        profile,
        isLoading,
        isSalonOwner,
        salonRegion,
        loginWithEmail,
        saveSalonProfile,
        setSessionUser: updateProfileLocally,
        logout,
        setDemoUser: updateProfileLocally,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
