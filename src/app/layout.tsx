import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";
import { SiteFrame } from "../components/SiteFrame";
import { DEFAULT_PUBLIC_ORIGIN } from "../lib/verdict";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

// Default production origin (set NEXT_PUBLIC_APP_URL to this in Vercel): https://getkeel.vercel.app
const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || DEFAULT_PUBLIC_ORIGIN;

export const metadata: Metadata = {
  title: {
    default: "Keel — know if the launch is still real",
    template: "%s · Keel",
  },
  description:
    "Public scan is free. Watch is $9/mo if you already shipped. Keel scores launched vs vapor and fails on P0 blockers.",
  metadataBase: new URL(appUrl),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${fraunces.variable} ${inter.variable}`}>
      <body className="antialiased">
        <SiteFrame>{children}</SiteFrame>
      </body>
    </html>
  );
}
