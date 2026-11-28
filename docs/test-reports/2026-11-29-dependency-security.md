# Verification Report - Pembaruan Keamanan Dependensi

Tanggal: 29 November 2026
Lingkungan: Windows, Node.js 24.18.0, npm 11.16.0, Next.js 16.4.6, Supabase CLI 2.117.0 (stack lokal terisolasi `sipeka-sec-check` pada port 564xx, dibangun dari volume kosong; aplikasi untuk E2E pada port 3100)

## Latar belakang

`npm audit` pada 29 November 2026 melaporkan 15 kerentanan. Tiga di antaranya ada pada dependensi produksi: Next.js 16.3.8 (critical), Zod 4.6.5 (high), dan Nodemailer 10.0.15 (moderate). Pada 9 Oktober 2026 dependensi produksi masih bersih.

## Cakupan

| Paket | Sebelum | Sesudah | Advisory dan relevansi |
| --- | --- | --- | --- |
| `next`, `eslint-config-next` | 16.3.8 | 16.4.6 | GHSA-2464-fhr4-w9xw (RCE pada optimasi gambar dengan file SVG) relevan karena landing page memakai `next/image`. Ikut diperbaiki: GHSA-p3m5-59mp-jv5r (DoS pada App Router) serta advisory cache dan gambar lain. Advisory untuk `use cache`, edge runtime, dan self-hosting tidak berdampak karena fitur itu tidak dipakai. |
| `zod` | 4.6.5 | 4.6.7 | GHSA-mrhx-c7xc-m3w5: memori dapat habis saat memvalidasi koleksi besar. Semua skema permintaan API memakai Zod. |
| `nodemailer` | 10.0.15 | 10.6.1 | Tiga advisory parser alamat. Paket belum di-import kode mana pun dan dipertahankan untuk rencana notifikasi email. |
| `vitest`, `@vitest/coverage-v8` | 5.0.1 | 5.0.5 | GHSA-qxg6-89mg-rqv8 dan GHSA-xp26-3454-mjgp pada `@vitest/mocker`. Hanya untuk pengujian. |
| Dependensi pengembangan tidak langsung | vite 8.3.0, undici 8.10.2, typescript-eslint 8.70.0 | vite 8.3.8, undici 8.13.1, typescript-eslint 8.73.0 (minimatch 11.0.9) | Advisory vite/launch-editor, undici, dan minimatch. Tidak ikut terdeploy. |

Versi dipilih dengan masa jeda rilis tujuh hari (`npm audit fix --before=2026-11-22`), sehingga tidak ada paket yang terbit kurang dari seminggu sebelum dipasang. Next.js 16.4.6 dirilis 9 November, Zod 4.6.7 pada 12 Oktober, Nodemailer 10.6.1 pada 20 November, dan Vitest 5.0.5 pada 15 Oktober. Di luar alat pengembangan, satu-satunya perubahan tidak langsung adalah `nanoid` 3.3.20 di bawah `postcss` milik Next.js.

## Hasil akhir

| Pemeriksaan | Hasil |
| --- | --- |
| `npm audit --omit=dev` | 0 kerentanan (sebelumnya 3: 1 critical, 1 high, 1 moderate) |
| `npm audit` seluruh dependensi | 0 kerentanan (sebelumnya 15: 1 critical, 3 high, 11 moderate) |
| ESLint seluruh proyek dan type-check | Lulus |
| Unit/contract test | Lulus: 106 test |
| Production build | Lulus. Tabel 111 rute identik dengan build Next.js 16.3.8, termasuk jenis statis dan dinamisnya |
| Build database dari volume kosong | Lulus: 27 migration dan seed |
| Integration test (berurutan, melalui role runtime) | Lulus: 45 test setelah pembaruan dependensi produksi, dan 45 test lagi setelah pembaruan Vitest. Keduanya pada database baru |
| Playwright E2E (desktop dan ponsel) | Lulus pada kedua tahap: 26 test, 8 dilewati sesuai desain project. Log server tanpa peringatan atau error |

## Catatan

- Next.js 16.4 tidak mengubah API yang dipakai proyek ini (`proxy`, `after`, `cookies`, route handler, dan `dynamic`). Nilai `quality` gambar di luar `images.qualities` kini ditolak, tetapi `next/image` di proyek ini memakai kualitas bawaan.
- Blok aturan yang dikelola `next dev` di `AGENTS.md` kini memakai heading tingkat dua, sesuai Next.js 16.4.6.
- E2E dapat berjalan di port selain 3000 dengan mengisi `PLAYWRIGHT_BASE_URL` dan `APP_ORIGIN` dengan alamat yang sama. Pemeriksaan ini memakai port 3100 karena port 3000 dipakai aplikasi lain.
- `next dev` menulis `next-env.d.ts` dengan jalur `.next/dev/types`, sedangkan `next build` memakai `.next/types`. Perubahan dari `next dev` itu tidak di-commit.
- Tidak ada migration atau environment variable baru. Setelah push ke `main`, Vercel membangun ulang dengan Next.js 16.4.6. Periksa halaman utama (gambar) dan login setelah deploy.
- npm 11 menampilkan peringatan `allow-scripts` untuk `esbuild` dan `unrs-resolver`. Keduanya sudah ada sebelumnya dengan versi yang sama.
- Pembaruan versi mayor yang tidak terkait kerentanan, seperti ESLint 10, TypeScript 7, `postgres` 4, `web-push` 4, dan Supabase CLI 3, sengaja tidak dilakukan.
