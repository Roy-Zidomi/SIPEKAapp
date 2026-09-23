import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "SIPEKA - Sistem Informasi Pemeliharaan Fasilitas Kampus",
    template: "%s | SIPEKA",
  },
  description: "Sistem Informasi Pemeliharaan Fasilitas Kampus terpadu, transparan, dan terverifikasi.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
