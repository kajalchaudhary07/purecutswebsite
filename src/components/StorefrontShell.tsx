"use client";

import React from "react";
import { usePathname } from "next/navigation";

import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { CartDrawer } from "@/components/CartDrawer";
import { QuickViewModal } from "@/components/QuickViewModal";
import { B2BModal } from "@/components/B2BModal";
import { Toast } from "@/components/Toast";

export function StorefrontShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute =
    pathname === "/dashboard" ||
    pathname?.startsWith("/dashboard/") ||
    pathname === "/admin" ||
    pathname?.startsWith("/admin/");

  if (isAdminRoute) {
    return (
      <>
        <div className="flex-1 min-h-screen">{children}</div>
        <Toast />
      </>
    );
  }

  return (
    <>
      <Header />

      <div
        className="flex-1"
        style={{ paddingTop: "var(--header-height, 0px)" }}
      >
        {children}
      </div>

      <Footer />
      <CartDrawer />
      <QuickViewModal />
      <B2BModal />
      <Toast />
    </>
  );
}
