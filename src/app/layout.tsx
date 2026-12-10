import type { Metadata, Viewport } from "next";
import { Geist_Mono, Instrument_Sans } from "next/font/google";
import { BACKGROUND_BOOT } from "@/lib/background";
import "./globals.css";

// Instrument Sans for everything; Geist Mono only where numbers are the content (the countdown, the logtime days).
const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-instrument", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

export const metadata: Metadata = {
  title: "42KL Dashboard",
  description: "Your 42 Kuala Lumpur status, upcoming events and the live cluster map on one page.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: the script below sets the saved background on <html> before React starts.
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BACKGROUND_BOOT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
