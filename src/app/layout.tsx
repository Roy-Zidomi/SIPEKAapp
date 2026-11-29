import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "SIPEKA - Sistem Informasi Pemeliharaan Fasilitas Kampus",
    template: "%s | SIPEKA",
  },
  description: "Sistem Informasi Pemeliharaan Fasilitas Kampus terpadu, transparan, dan terverifikasi.",
  applicationName: "SIPEKA Campus",
  appleWebApp: { title: "SIPEKA", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0f766e" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1715" },
  ],
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Every page is rendered per request, so its scripts can carry the nonce of that
  // request's Content-Security-Policy (src/proxy.ts). A prerendered page would
  // ship scripts without one, and the browser would refuse to run them.
  await connection();
  return (
    <html lang="id" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
