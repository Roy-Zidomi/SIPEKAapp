# Verification Report - Loan Deadline Reminders

Tanggal: 7 Oktober 2026
Lingkungan: Windows, Node.js 24.18.0, npm 11.16.0, Next.js 16.3.5, Supabase lokal

## Cakupan

- klasifikasi deadline `DUE_SOON` dan `OVERDUE` dari `ON_LOAN` + `due_at`;
- recipient matrix: due-soon hanya peminjam, overdue peminjam dan seluruh Admin aktif;
- deduplikasi berbasis `(recipient_id, event_key)`;
- RLS inbox dan insert notification lintas penerima;
- antrean Web Push per subscription;
- status tenggat turunan, filter, urutan prioritas, dan ringkasan Admin;
- audit eksekusi job serta monitoring outbox yang hanya dapat dibaca Admin;
- autentikasi Bearer pada endpoint job;
- production build dan route discovery Next.js.

## Hasil

| Pemeriksaan | Hasil |
| --- | --- |
| `npm.cmd run verify` | Lulus: lint, type-check, 59 unit/contract tests, production build |
| `npm.cmd run test:integration` | Lulus: 16 database/Auth integration tests |
| `supabase db lint --local --level warning` | Lulus: tidak ada schema error |
| HTTP smoke tanpa Bearer | Lulus: `401 INVALID_CRON_AUTHORIZATION` |
| HTTP smoke dengan Bearer | Lulus: `200`, hasil hanya berupa counter aman |
| Eksekusi reminder dua kali | Lulus: eksekusi kedua membuat 0 notifikasi tambahan |
| RLS lintas reporter | Lulus: reporter lain membaca 0 notification |
| Push outbox | Lulus: notification baru membuat tepat satu delivery untuk subscription aktif |
| Filter tenggat | Lulus: `DUE_SOON` dan `OVERDUE` hanya mengembalikan pinjaman `ON_LOAN` yang sesuai |
| Monitoring Admin | Lulus: Admin membaca audit job dan agregat delivery; Reporter membaca nol baris |

Migration `202610070013_notification_idempotency_function.sql` diterapkan secara forward pada database lokal. Fungsi memakai `SECURITY INVOKER`, sehingga insert tetap diperiksa oleh policy RLS; exception lokal hanya menangani unique event key tanpa menggagalkan transaksi utama.

Migration `202610070014_push_delivery_admin_monitoring.sql` juga diterapkan secara forward dan lolos DB lint. Policy ini hanya menambahkan SELECT pada `app.push_deliveries` untuk actor dengan role `ADMIN`; panel UI menggunakan counter agregat dan tidak menampilkan endpoint atau kunci subscription.

## Batas validasi

- Vercel Cron produksi dan Web Push melalui endpoint push publik belum dapat diuji tanpa deployment HTTPS serta VAPID production.
- Vercel Hobby menjalankan job maksimal sekali sehari dengan presisi per jam. Karena itu due-soon memakai jendela 48 jam dan overdue diproses pada job harian berikutnya.
- Clean database reset tidak dijalankan karena dapat menghapus data lokal; migration forward dan DB lint telah lulus.
- HTTP smoke baru tidak diulang untuk panel monitoring karena kontrol lingkungan menolak peluncuran background server. Kontrak route tetap tercakup build, sedangkan persistence dan RLS monitoring diuji langsung melalui integration test PostgreSQL.
