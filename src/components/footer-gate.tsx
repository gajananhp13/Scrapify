"use client";

import { usePathname } from "next/navigation";

/** Hides the footer on the home page, which is a fixed-height, no-scroll tool screen. */
export function FooterGate({ children }: { children: React.ReactNode }) {
  return usePathname() === "/" ? null : <>{children}</>;
}
