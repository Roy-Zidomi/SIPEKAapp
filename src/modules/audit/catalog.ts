// Readable names for the actions recorded in app.activity_logs, grouped the way
// an Admin looks for them. An action missing here still shows, as readable text.

export const activityCategories = {
  tickets: "Laporan & helpdesk",
  readiness: "Kesiapan ruang",
  bookings: "Booking ruang",
  loans: "Peminjaman alat",
  admin: "Akun, data induk & pengaturan",
  account: "Profil & keamanan akun",
  announcements: "Pengumuman layanan",
  automation: "Proses otomatis",
} as const;

export type ActivityCategory = keyof typeof activityCategories;

const actions: Record<string, { label: string; category: ActivityCategory }> = {
  TICKET_CREATED: { label: "Laporan fasilitas dibuat", category: "tickets" },
  HELPDESK_TICKET_CREATED: { label: "Permintaan helpdesk dibuat", category: "tickets" },
  TICKET_REQUEST_INFORMATION: { label: "Informasi tambahan diminta", category: "tickets" },
  TICKET_TRIAGE: { label: "Laporan ditriage", category: "tickets" },
  TICKET_REJECT: { label: "Laporan ditolak", category: "tickets" },
  TICKET_DUPLICATE: { label: "Laporan ditandai duplikat", category: "tickets" },
  TICKET_ASSIGNED: { label: "Pelaksana ditugaskan", category: "tickets" },
  TICKET_REASSIGNED: { label: "Pelaksana dialihkan", category: "tickets" },
  TICKET_START: { label: "Pekerjaan dimulai", category: "tickets" },
  TICKET_WAIT: { label: "Pekerjaan ditunda", category: "tickets" },
  TICKET_RESUME: { label: "Pekerjaan dilanjutkan", category: "tickets" },
  TICKET_CANCEL: { label: "Laporan dibatalkan", category: "tickets" },
  WORK_LOG_CREATED: { label: "Catatan pekerjaan ditambahkan", category: "tickets" },
  RESOLUTION_SUBMITTED: { label: "Hasil pekerjaan diajukan", category: "tickets" },
  RESOLUTION_VERIFIED: { label: "Hasil pekerjaan diverifikasi", category: "tickets" },
  COMMENT_CREATED: { label: "Komentar ditambahkan", category: "tickets" },
  TICKET_FEEDBACK: { label: "Penilaian pelapor diberikan", category: "tickets" },
  TICKET_FOLLOWED: { label: "Laporan diikuti", category: "tickets" },
  TICKET_TARGET_REVISED: { label: "Target penyelesaian direvisi", category: "tickets" },

  READINESS_CHECK_FINALIZED: { label: "Pemeriksaan kesiapan disimpan", category: "readiness" },
  READINESS_TICKET_CREATED: { label: "Laporan temuan kritis dibuat", category: "readiness" },
  READINESS_TEMPLATE_CREATED: { label: "Template kesiapan dibuat", category: "readiness" },

  BOOKING_SUBMITTED: { label: "Booking diajukan", category: "bookings" },
  BOOKING_APPROVE: { label: "Booking disetujui", category: "bookings" },
  BOOKING_REJECT: { label: "Booking ditolak", category: "bookings" },
  BOOKING_CANCELLED: { label: "Booking dibatalkan", category: "bookings" },
  BOOKING_CHECKED_IN: { label: "Check-in booking", category: "bookings" },
  BOOKING_CHECKED_OUT: { label: "Checkout ruang oleh pemohon", category: "bookings" },
  BOOKING_COMPLETE: { label: "Booking diselesaikan", category: "bookings" },
  BOOKING_MARK_NO_SHOW: { label: "Booking ditandai tidak hadir", category: "bookings" },
  BOOKING_EXPIRED: { label: "Booking kedaluwarsa", category: "bookings" },
  BOOKABLE_RESOURCE_CREATED: { label: "Ruang booking dibuat", category: "bookings" },
  BOOKABLE_RESOURCE_UPDATED: { label: "Status ruang booking diubah", category: "bookings" },
  BOOKABLE_RESOURCE_POLICY_UPDATED: { label: "Aturan ruang booking diubah", category: "bookings" },
  RESOURCE_BLACKOUT_CREATED: { label: "Ruang ditutup sementara", category: "bookings" },
  RESOURCE_BLACKOUT_DELETED: { label: "Penutupan ruang dihapus", category: "bookings" },

  LOAN_SUBMITTED: { label: "Peminjaman diajukan", category: "loans" },
  LOAN_APPROVED: { label: "Peminjaman disetujui", category: "loans" },
  LOAN_REJECTED: { label: "Peminjaman ditolak", category: "loans" },
  LOAN_CANCELLED: { label: "Peminjaman dibatalkan", category: "loans" },
  LOAN_CHECKED_OUT: { label: "Alat diserahkan", category: "loans" },
  LOAN_RETURN_REPORTED: { label: "Pemohon melaporkan selesai meminjam", category: "loans" },
  LOAN_RETURNED: { label: "Alat dikembalikan", category: "loans" },
  LOAN_EXPIRED: { label: "Peminjaman kedaluwarsa", category: "loans" },
  EQUIPMENT_TYPE_CREATED: { label: "Jenis alat dibuat", category: "loans" },
  EQUIPMENT_TYPE_UPDATED: { label: "Status jenis alat diubah", category: "loans" },
  EQUIPMENT_ASSET_CREATED: { label: "Aset alat dibuat", category: "loans" },
  EQUIPMENT_ASSET_STATUS_CHANGED: { label: "Status aset alat diubah", category: "loans" },

  USER_CREATED: { label: "Akun dibuat", category: "admin" },
  USER_UPDATED: { label: "Akun diubah", category: "admin" },
  USER_CREDENTIALS_RESET: { label: "Kata sandi akun direset", category: "admin" },
  MASTER_CREATED: { label: "Data induk ditambahkan", category: "admin" },
  MASTER_UPDATED: { label: "Data induk diubah", category: "admin" },
  SERVICE_SETTINGS_UPDATED: { label: "Pengaturan layanan diubah", category: "admin" },
  PRIORITY_TARGETS_UPDATED: { label: "Target waktu prioritas diubah", category: "admin" },
  VERIFICATION_RULE_UPDATED: { label: "Aturan verifikasi hasil diubah", category: "admin" },
  SERVICE_HOLIDAY_ADDED: { label: "Hari libur layanan ditambahkan", category: "admin" },
  SERVICE_HOLIDAY_REMOVED: { label: "Hari libur layanan dihapus", category: "admin" },
  ATTACHMENT_CLEANUP: { label: "Lampiran terbengkalai dibersihkan", category: "admin" },
  DATA_EXPORTED: { label: "Data diekspor", category: "admin" },

  PASSWORD_CHANGED: { label: "Kata sandi diganti", category: "account" },
  PROFILE_NAME_UPDATED: { label: "Nama profil diubah", category: "account" },
  PROFILE_AVATAR_UPDATED: { label: "Foto profil diubah", category: "account" },
  PROFILE_AVATAR_REMOVED: { label: "Foto profil dihapus", category: "account" },
  EMAIL_NOTIFICATIONS_ENABLED: { label: "Notifikasi email diaktifkan", category: "account" },
  EMAIL_NOTIFICATIONS_DISABLED: { label: "Notifikasi email dinonaktifkan", category: "account" },

  ANNOUNCEMENT_PUBLISHED: { label: "Pengumuman diterbitkan", category: "announcements" },
  ANNOUNCEMENT_UPDATED: { label: "Pengumuman diubah", category: "announcements" },
  ANNOUNCEMENT_ENDED: { label: "Pengumuman diakhiri", category: "announcements" },

  HOUSEKEEPING_JOB: { label: "Perapian otomatis harian", category: "automation" },
  LOAN_REMINDER_JOB: { label: "Otomasi pengingat peminjaman", category: "automation" },
};

const resourceTypes: Record<string, string> = {
  ticket: "Laporan",
  assignment: "Penugasan",
  work_log: "Catatan pekerjaan",
  resolution: "Hasil pekerjaan",
  verification: "Verifikasi",
  ticket_comment: "Komentar",
  readiness_check: "Pemeriksaan kesiapan",
  readiness_template: "Template kesiapan",
  booking: "Booking",
  bookable_resource: "Ruang booking",
  loan: "Peminjaman",
  equipment_type: "Jenis alat",
  equipment_asset: "Aset alat",
  user: "Akun",
  user_profile: "Profil",
  buildings: "Gedung",
  rooms: "Ruangan",
  "facility-categories": "Kategori fasilitas",
  facilities: "Fasilitas",
  "service-domains": "Domain layanan",
  "ticket-categories": "Kategori laporan",
  vendors: "Vendor",
  technicians: "Pelaksana",
  service_settings: "Pengaturan layanan",
  maintenance: "Pemeliharaan",
  export: "Ekspor data",
  announcement: "Pengumuman",
  AUTOMATION: "Otomasi",
};

function readable(code: string) {
  const text = code.replaceAll("_", " ").replaceAll("-", " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function activityLabel(action: string): string {
  return actions[action]?.label ?? readable(action);
}

export function activityCategory(action: string): ActivityCategory | undefined {
  return actions[action]?.category;
}

export function activityResourceLabel(resourceType: string): string {
  return resourceTypes[resourceType] ?? readable(resourceType);
}

/** The action codes of one category, for filtering the log. */
export function actionsInCategory(category: ActivityCategory): string[] {
  return Object.entries(actions).filter(([, entry]) => entry.category === category).map(([code]) => code);
}

export function isActivityCategory(value: unknown): value is ActivityCategory {
  return typeof value === "string" && Object.hasOwn(activityCategories, value);
}

/** Where an Admin can open the object a log entry is about; tickets are not readable by Admins. */
export function activityResourceHref(resourceType: string, resourceId: string): string | undefined {
  if (!/^[0-9a-f-]{36}$/i.test(resourceId)) return undefined;
  if (resourceType === "booking") return `/app/bookings/${resourceId}`;
  if (resourceType === "loan") return `/app/loans/${resourceId}`;
  if (resourceType === "bookable_resource") return `/app/admin/services/resources/${resourceId}`;
  if (resourceType === "announcement") return `/app/announcements#pengumuman-${resourceId}`;
  return undefined;
}
