import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Contact Us | PureCuts",
  description: "Contact PureCuts for help with orders, salon supplies and product enquiries.",
  alternates: { canonical: "/contact-us" },
};

export default function ContactLayout({ children }: { children: ReactNode }) { return children; }
