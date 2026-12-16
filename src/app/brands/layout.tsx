import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Beauty and Salon Brands | PureCuts",
  description: "Explore salon, haircare and beauty brands available at PureCuts.",
  alternates: { canonical: "/brands" },
};

export default function BrandsLayout({ children }: { children: ReactNode }) { return children; }
