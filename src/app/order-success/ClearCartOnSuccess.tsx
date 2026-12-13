"use client";

import { useEffect } from "react";

import { useStore } from "@/context/StoreContext";

export default function ClearCartOnSuccess() {
  const { clearCart } = useStore();

  useEffect(() => {
    clearCart();
    // Run once on mount; clearCart is recreated on every state change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
