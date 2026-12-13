import type { Metadata } from "next";
import DashboardClient from "./DashboardClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "PureCuts Admin",
  robots: {
    index: false,
    follow: false,
  },
};

export default function DashboardGatePage() {
  return <DashboardClient />;
}
