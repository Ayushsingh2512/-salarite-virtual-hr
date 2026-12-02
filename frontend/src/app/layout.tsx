import type { Metadata } from "next";
import type { ReactNode } from "react";
import { GeistSans } from "geist/font/sans";

import { Providers } from "@/lib/queries";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Salarite Virtual HR Prototype", template: "%s · Salarite Virtual HR" },
  description: "Internship assignment prototype for a Salarite Virtual HR hiring workspace.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="en" className={GeistSans.variable}><body><Providers>{children}</Providers></body></html>;
}
