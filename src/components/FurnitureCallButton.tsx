"use client";

import { useState } from "react";

export function FurnitureCallButton({ className }: { className?: string }) {
  const [visible, setVisible] = useState(false);
  return <div className="flex flex-col items-center gap-1">
    <button type="button" onClick={() => setVisible(true)} className={className}>Add</button>
    {visible && <a href="tel:9579177826" className="text-sm font-bold text-[#795BCB] whitespace-nowrap" aria-label="Call 9579177826">Call 9579177826</a>}
  </div>;
}
