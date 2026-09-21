import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "FixFlow Campus",
    template: "%s | FixFlow Campus",
  },
  description: "Sistem manajemen pemeliharaan fasilitas kampus.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
