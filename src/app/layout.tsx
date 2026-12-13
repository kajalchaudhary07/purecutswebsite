import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Inter } from "next/font/google";

import "./globals.css";
import "leaflet/dist/leaflet.css";

import { StoreProvider } from "@/context/StoreContext";
import { AuthProvider } from "@/context/AuthContext";
import { StorefrontShell } from "@/components/StorefrontShell";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PureCuts - Professional Salon, Beauty & Personal Care Superstore",
  description:
    "Official PureCuts Marketplace. Genuine salon supplies, Matrix, L'Oréal Majirel, Schwarzkopf Bonacure, Ikonic straighteners, Wahl clippers, and Dr. Rashel facial kits with express Pune Wagholi dispatch.",
  keywords:
    "PureCuts, salon supplies, beauty marketplace, hair color, loreal majirel, matrix masque, wahl super taper, ikonic hair dryer, dr rashel cream, salon furniture, salon disposables, pune wagholi",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="en">
      <body
        className={`${inter.className} bg-white text-[#333333] antialiased min-h-screen flex flex-col`}
      >
        <AuthProvider>
          <StoreProvider>
            <StorefrontShell>{children}</StorefrontShell>
          </StoreProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
