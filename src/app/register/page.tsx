"use client";

import React, { FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
} from "lucide-react";

import logo from "../../image/purecuts_logo_no_bg-cropped.png";
import { useStore } from "@/context/StoreContext";
import { useAuth } from "@/context/AuthContext";

export default function RegisterPage() {
  const router = useRouter();
  const { showToast, pincode: savedPincode } = useStore();
  const { setSessionUser } = useAuth();

  const [step, setStep] = useState<"form" | "otp">("form");

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [otp, setOtp] = useState("");
  const [countdown, setCountdown] = useState(0);
  const [devOtpHint, setDevOtpHint] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const sendEmailOtp = async () => {
    setError("");
    setSuccess("");
    setDevOtpHint("");

    const cleanName = name.trim();
    const cleanPhone = phone.replace(/\D/g, "");
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setError("Please enter your full name.");
      return;
    }

    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setError("Please enter a valid 10-digit Indian mobile number.");
      return;
    }

    if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    try {
      setLoading(true);
      const res = await fetch("/api/auth/register/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cleanName,
          phone: cleanPhone,
          email: cleanEmail,
          password,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setError(data?.error || "Unable to send verification OTP.");
        return;
      }

      setStep("otp");
      setOtp("");
      setCountdown(30);
      if (data.devOtp) {
        setDevOtpHint(String(data.devOtp));
      }
      setSuccess(
        data.message || `Verification OTP sent to ${cleanEmail}.`,
      );
    } catch (err: any) {
      setError(err?.message || "Unable to send verification OTP.");
    } finally {
      setLoading(false);
    }
  };

  const handleSignupSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await sendEmailOtp();
  };

  const handleVerifyOtp = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    const cleanOtp = otp.replace(/\D/g, "").slice(0, 6);
    if (cleanOtp.length !== 6) {
      setError("Please enter the 6-digit OTP sent to your email.");
      return;
    }

    const pinToUse =
      savedPincode ||
      (typeof window !== "undefined"
        ? localStorage.getItem("purecuts_pincode") || ""
        : "");

    try {
      setLoading(true);
      const res = await fetch("/api/auth/register/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          otp: cleanOtp,
          pincode: pinToUse,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.user) {
        setError(data?.error || "Invalid or expired OTP. Please try again.");
        return;
      }

      setSessionUser(data.user);
      showToast?.("✓ Account created and signed in!");
      router.push("/");
    } catch (err: any) {
      setError(err?.message || "Unable to verify OTP. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#F8F7FC] flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-5xl">
        <div className="grid lg:grid-cols-2 overflow-hidden rounded-3xl bg-white shadow-[0_20px_70px_rgba(70,45,130,0.12)] border border-[#E9E4F7]">
          {/* LEFT SIDE */}
          <section className="hidden lg:flex relative overflow-hidden bg-[#795BCB] text-white p-12 xl:p-14">
            <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-white/10" />
            <div className="absolute -bottom-32 -left-24 h-80 w-80 rounded-full bg-white/10" />

            <div className="relative z-10 flex flex-col justify-between w-full">
              <div>
                <div className="inline-flex items-center rounded-2xl bg-white px-5 py-3 shadow-lg">
                  <Image
                    src={logo}
                    alt="PureCuts"
                    width={150}
                    height={60}
                    priority
                    className="h-auto w-[150px] object-contain"
                  />
                </div>
              </div>

              <div className="max-w-xl py-10">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-medium backdrop-blur-sm mb-6">
                  <ShieldCheck className="h-4 w-4" />
                  Quick Account Setup
                </div>

                <h1 className="text-4xl font-bold leading-tight tracking-tight">
                  Create your
                  <span className="block text-white/85">PureCuts account.</span>
                </h1>

                <p className="mt-5 text-base leading-7 text-white/80">
                  One unified account for all your salon &amp; beauty shopping.
                  Verify your email once and start ordering right away.
                </p>
              </div>

              <div className="text-sm text-white/60">
                © {new Date().getFullYear()} PureCuts. All rights reserved.
              </div>
            </div>
          </section>

          {/* RIGHT SIDE - SIGN UP */}
          <section className="flex items-center justify-center p-6 sm:p-10 lg:p-12">
            <div className="w-full max-w-md">
              <div className="flex justify-center lg:hidden mb-8">
                <Image
                  src={logo}
                  alt="PureCuts"
                  width={150}
                  height={60}
                  priority
                  className="h-auto w-[150px] object-contain"
                />
              </div>

              {step === "form" ? (
                <>
                  <div className="mb-6">
                    <p className="text-xs font-bold tracking-wider text-[#795BCB] uppercase mb-1">
                      Create Account
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                      Sign Up to PureCuts
                    </h2>
                    <p className="mt-1.5 text-xs sm:text-sm text-slate-500">
                      Enter your basic details and verify your email with an OTP.
                    </p>
                  </div>

                  {error && (
                    <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-700 font-semibold">
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleSignupSubmit} className="space-y-4">
                    <div>
                      <label
                        htmlFor="signup-name"
                        className="block text-xs font-bold text-slate-700 mb-1.5"
                      >
                        Full Name
                      </label>
                      <div className="relative">
                        <UserRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          id="signup-name"
                          type="text"
                          required
                          maxLength={50}
                          value={name}
                          onChange={(e) => {
                            setName(
                              e.target.value
                                .replace(/[^a-zA-Z\s'-]/g, "")
                                .replace(/^\s+/, ""),
                            );
                            setError("");
                          }}
                          placeholder="Enter your full name"
                          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-11 pr-4 text-sm font-semibold text-slate-900 outline-none transition focus:border-[#795BCB] focus:ring-3 focus:ring-[#795BCB]/15"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="signup-phone"
                        className="block text-xs font-bold text-slate-700 mb-1.5"
                      >
                        Mobile Number
                      </label>
                      <div className="relative">
                        <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <span className="absolute left-10 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                          +91
                        </span>
                        <input
                          id="signup-phone"
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          required
                          value={phone}
                          onChange={(e) => {
                            setPhone(e.target.value.replace(/\D/g, "").slice(0, 10));
                            setError("");
                          }}
                          placeholder="10-digit mobile number"
                          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-20 pr-4 text-sm font-semibold text-slate-900 outline-none transition focus:border-[#795BCB] focus:ring-3 focus:ring-[#795BCB]/15"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="signup-email"
                        className="block text-xs font-bold text-slate-700 mb-1.5"
                      >
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          id="signup-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value.replace(/\s/g, ""));
                            setError("");
                          }}
                          placeholder="you@example.com"
                          autoComplete="email"
                          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-11 pr-4 text-sm font-semibold text-slate-900 outline-none transition focus:border-[#795BCB] focus:ring-3 focus:ring-[#795BCB]/15"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="signup-password"
                        className="block text-xs font-bold text-slate-700 mb-1.5"
                      >
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          id="signup-password"
                          type={showPassword ? "text" : "password"}
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            setError("");
                          }}
                          placeholder="Minimum 6 characters"
                          autoComplete="new-password"
                          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-11 pr-11 text-sm font-semibold text-slate-900 outline-none transition focus:border-[#795BCB] focus:ring-3 focus:ring-[#795BCB]/15"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="group flex w-full items-center justify-center gap-2 rounded-xl bg-[#795BCB] px-5 py-3 text-sm font-extrabold text-white shadow-md shadow-[#795BCB]/25 transition hover:bg-[#6246B0] hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                    >
                      {loading ? (
                        <>
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                          Sending Email OTP...
                        </>
                      ) : (
                        <>
                          Sign Up
                          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                        </>
                      )}
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setStep("form");
                      setError("");
                      setSuccess("");
                    }}
                    className="mb-5 inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#795BCB]"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Edit details
                  </button>

                  <div className="mb-6">
                    <p className="text-xs font-bold tracking-wider text-[#795BCB] uppercase mb-1">
                      Step 2 of 2
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                      Verify Your Email
                    </h2>
                    <p className="mt-1.5 text-xs sm:text-sm text-slate-500">
                      We sent a 6-digit verification code to{" "}
                      <strong className="text-slate-800">{email.trim().toLowerCase()}</strong>.
                    </p>
                  </div>

                  {error && (
                    <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-700 font-semibold">
                      {error}
                    </div>
                  )}

                  {success && (
                    <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm text-emerald-800 font-semibold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{success}</span>
                    </div>
                  )}

                  {devOtpHint && (
                    <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                      <strong>Local Test OTP:</strong>{" "}
                      <span className="font-mono font-bold text-sm">{devOtpHint}</span>{" "}
                      <span className="block mt-0.5 text-[11px] text-amber-800">
                        Add SMTP_USER &amp; SMTP_PASS in .env.local to send real emails to users&apos; inboxes.
                      </span>
                    </div>
                  )}

                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label
                          htmlFor="signup-otp"
                          className="block text-xs font-bold text-slate-700"
                        >
                          6-Digit Email OTP
                        </label>
                        {countdown > 0 ? (
                          <span className="text-xs font-semibold text-slate-400">
                            Resend in {countdown}s
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={sendEmailOtp}
                            disabled={loading}
                            className="text-xs font-bold text-[#795BCB] hover:text-[#6246B0] cursor-pointer"
                          >
                            Resend OTP
                          </button>
                        )}
                      </div>

                      <div className="relative">
                        <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          id="signup-otp"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          value={otp}
                          onChange={(e) => {
                            setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                            setError("");
                          }}
                          placeholder="Enter 6-digit OTP"
                          autoComplete="one-time-code"
                          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-11 pr-4 text-sm font-bold tracking-[0.25em] text-slate-900 outline-none transition focus:border-[#795BCB] focus:ring-3 focus:ring-[#795BCB]/15"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || otp.length !== 6}
                      className="group flex w-full items-center justify-center gap-2 rounded-xl bg-[#795BCB] px-5 py-3 text-sm font-extrabold text-white shadow-md shadow-[#795BCB]/25 transition hover:bg-[#6246B0] hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                    >
                      {loading ? (
                        <>
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                          Verifying Email...
                        </>
                      ) : (
                        <>
                          Verify &amp; Sign In
                          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                        </>
                      )}
                    </button>
                  </form>
                </>
              )}

              <div className="mt-6 text-center">
                <p className="text-xs text-slate-500">
                  Already have an account?{" "}
                  <Link
                    href="/login"
                    className="font-bold text-[#795BCB] hover:text-[#6246B0]"
                  >
                    Sign In
                  </Link>
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
