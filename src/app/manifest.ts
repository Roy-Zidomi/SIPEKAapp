import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SIPEKA Campus",
    short_name: "SIPEKA",
    description: "Lapor kerusakan fasilitas, booking ruang, dan pinjam alat kampus.",
    lang: "id",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#f5f7fa",
    theme_color: "#0f766e",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Buat laporan", url: "/app/tickets/new" },
      { name: "Notifikasi", url: "/app/notifications" },
    ],
  };
}
