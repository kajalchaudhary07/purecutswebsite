import React from "react";
import 
 LoginPage  from "../client/LoginPage";

export const metadata = {
  title: "Sign in - PureCuts",
  description: "Sign in to your PureCuts salon and beauty marketplace account.",
  robots: { index: false, follow: false },
};

export default function LoginRoute() {
  return <LoginPage />;
}
