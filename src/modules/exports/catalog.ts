import type { Role } from "@/modules/tickets/domain";

// What each export contains and who may download it. Ticket exports are for
// Coordinators only: Admins do not read ticket contents. Bookings, loans and the
// activity log are for Admins, who run those services.
export const exportDatasets = {
  tickets: {
    label: "Laporan & helpdesk",
    description: "Laporan fasilitas dan permintaan helpdesk beserta status, target waktu, pelaksana terakhir, jumlah pengikut, penilaian pelapor, dan rujukan duplikat. Isi deskripsi dan foto tidak ikut diekspor.",
    periodBasis: "tanggal laporan dikirim",
    roles: ["COORDINATOR"],
    // New columns go last so spreadsheets built on earlier exports keep their positions.
    columns: [
      "Nomor laporan", "Judul", "Domain layanan", "Kategori", "Prioritas", "Status", "Asal laporan", "Gedung", "Ruangan",
      "Pelapor", "Dikirim", "Ditriage pertama", "Mulai dikerjakan", "Ditutup", "Berakhir tanpa penyelesaian",
      "Target selesai", "Status target", "Pelaksana terakhir", "Jumlah pengikut", "Penilaian (1-5)",
      "Duplikat dari", "Jumlah duplikat",
    ],
  },
  bookings: {
    label: "Booking ruang",
    description: "Setiap booking ruang dan laboratorium beserta pemohon, waktu penggunaan, keputusan, pembatalan, dan check-in.",
    periodBasis: "waktu mulai penggunaan",
    roles: ["ADMIN"],
    columns: [
      "Kode ruang", "Nama ruang", "Gedung", "Pemohon", "Tujuan", "Peserta", "Mulai", "Selesai", "Durasi (menit)", "Status",
      "Diputuskan oleh", "Waktu keputusan", "Alasan keputusan", "Dibatalkan oleh", "Alasan pembatalan", "Check-in",
      "Selesai digunakan", "Diajukan",
    ],
  },
  loans: {
    label: "Peminjaman alat",
    description: "Setiap permintaan peminjaman beserta alat yang diminta, aset yang dialokasikan, serah terima, pengembalian, keterlambatan, dan kondisi alat saat kembali.",
    periodBasis: "waktu mulai peminjaman",
    roles: ["ADMIN"],
    columns: [
      "ID peminjaman", "Peminjam", "Tujuan", "Alat diminta", "Aset dialokasikan", "Mulai", "Batas kembali", "Status",
      "Diputuskan oleh", "Waktu keputusan", "Alasan keputusan", "Diserahkan", "Dikembalikan", "Terlambat",
      "Kondisi saat kembali", "Diajukan",
    ],
  },
  activity: {
    label: "Log aktivitas",
    description: "Jejak tindakan penting: pelaku, waktu, aktivitas, objek, dan rincian perubahan yang tercatat.",
    periodBasis: "waktu aktivitas",
    roles: ["ADMIN"],
    columns: ["Waktu", "Pelaku", "Peran", "Kategori", "Aktivitas", "Kode aksi", "Jenis objek", "ID objek", "Rincian", "Request ID"],
  },
} as const satisfies Record<string, { label: string; description: string; periodBasis: string; roles: readonly Role[]; columns: readonly string[] }>;

export type ExportDataset = keyof typeof exportDatasets;

export function isExportDataset(value: unknown): value is ExportDataset {
  return typeof value === "string" && Object.hasOwn(exportDatasets, value);
}

export function exportDatasetsFor(role: Role): ExportDataset[] {
  return (Object.keys(exportDatasets) as ExportDataset[])
    .filter((dataset) => (exportDatasets[dataset].roles as readonly Role[]).includes(role));
}
