import {
  ArrowsClockwise,
  Camera,
  CheckCircle,
  ClockCounterClockwise,
  LockKey,
  ShieldCheck,
  UsersThree,
  Buildings,
  Lightning,
  Sparkle,
  ArrowRight,
} from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import teamImage from "../../public/fixflow-team-workflow.webp";
import styles from "@/app/landing.module.css";
import {
  FaqAccordion,
  RoleExplorer,
  WorkflowSimulator,
} from "@/components/landing/interactive-sections";
import { LandingThemeShell } from "@/components/landing/landing-theme-shell";
import {
  HeroActions,
  HeroCopy,
  HeroCopyItem,
  HeroVisual,
  MotionReveal,
} from "@/components/landing/motion-elements";

export const metadata: Metadata = {
  title: "SIPEKA - Sistem Informasi Pemeliharaan Fasilitas Kampus",
  description:
    "Hubungkan pelapor, koordinator, teknisi, dan vendor dalam satu alur pemeliharaan fasilitas kampus yang cepat, transparan, dan terverifikasi.",
};

const corePillars = [
  {
    icon: Lightning,
    title: "Respons Cepat & Tepat Sasaran",
    body: "Laporan langsung masuk ke antrean triage koordinator tanpa harus menunggu surat pengantar atau birokrasi manual.",
  },
  {
    icon: UsersThree,
    title: "Kolaborasi Lintas Peran",
    body: "Pelapor, koordinator, teknisi internal, dan mitra vendor terhubung dalam rantai koordinasi yang terstruktur.",
  },
  {
    icon: CheckCircle,
    title: "Penutupan Berbasis Verifikasi",
    body: "Tiket tidak bisa ditutup sepihak oleh teknisi; hasil perbaikan wajib diuji dan diverifikasi oleh koordinator.",
  },
] as const;

export default function HomePage() {
  return (
    <LandingThemeShell>
      <main className={styles.main}>
        {/* =========================================
            SECTION 1: HERO (BERANDA)
            ========================================= */}
        <section className={styles.hero} id="beranda">
          <HeroCopy>
            <HeroCopyItem>
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--lp-border-strong)] bg-[var(--lp-surface-muted)] px-3.5 py-1 text-xs font-semibold text-[var(--lp-accent)] mb-4">
                <Sparkle size={14} weight="fill" className="text-[var(--lp-accent)]" />
                <span>Sistem Informasi Pemeliharaan Fasilitas Kampus</span>
              </div>
            </HeroCopyItem>
            <HeroCopyItem>
              <h1 className="landing-hero-title">
                <span>Lapor fasilitas.</span>
                <span>Tindak cepat & terverifikasi.</span>
              </h1>
            </HeroCopyItem>
            <HeroCopyItem>
              <p className="landing-hero-copy">
                SIPEKA menghubungkan pelapor, koordinator, teknisi internal, dan vendor eksternal
                dalam satu platform terpadu. Kerusakan fasilitas tercatat akurat, ditangani segera,
                dan diverifikasi secara transparan.
              </p>
            </HeroCopyItem>
            <HeroCopyItem>
              <HeroActions />
            </HeroCopyItem>
          </HeroCopy>
          <HeroVisual />
        </section>

        {/* METRICS STRIP */}
        <MotionReveal className={styles.metrics} amount={0.4}>
          <div className={styles.metric}>
            <strong>4 Peran Terpisah</strong>
            <span>Pelapor, Koordinator, Teknisi, & Admin dengan wewenang yang tegas</span>
          </div>
          <div className={styles.metric}>
            <strong>1 Penugasan Aktif</strong>
            <span>Mencegah tumpang tindih pengerjaan antara teknisi & vendor</span>
          </div>
          <div className={styles.metric}>
            <strong>Audit Terverifikasi</strong>
            <span>Setiap perbaikan wajib lolos uji lapangan sebelum tiket ditutup</span>
          </div>
        </MotionReveal>

        {/* =========================================
            SECTION 2: TENTANG SIPEKA (ABOUT)
            ========================================= */}
        <section className={styles.section} id="tentang">
          <MotionReveal className={styles.sectionHeading}>
            <p className="landing-eyebrow">Tentang SIPEKA</p>
            <h2>Mengakhiri Laporan Rusak yang Hilang Tanpa Kabar.</h2>
            <p>
              Kerusakan fasilitas di kampus sering kali lambat tertangani karena pelaporan lisan
              yang tidak terdokumentasi dan birokrasi penugasan yang tumpang tindih. SIPEKA hadir
              memberikan kepastian dan transparansi penuh untuk seluruh civitas akademika.
            </p>
          </MotionReveal>

          <div className="mt-12 grid gap-6 sm:grid-cols-3">
            {corePillars.map((pillar, idx) => {
              const Icon = pillar.icon;
              return (
                <MotionReveal
                  className="rounded-2xl border border-[var(--lp-border)] bg-[var(--lp-surface)] p-6 transition-all hover:border-[var(--lp-accent)] hover:shadow-lg"
                  delay={idx * 0.08}
                  key={pillar.title}
                >
                  <div className="inline-grid h-12 w-12 place-items-center rounded-xl bg-[var(--lp-surface-muted)] text-[var(--lp-accent)]">
                    <Icon size={24} weight="duotone" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold tracking-tight text-[var(--lp-text)]">
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--lp-muted)]">
                    {pillar.body}
                  </p>
                </MotionReveal>
              );
            })}
          </div>
        </section>

        {/* =========================================
            SECTION 3: ALUR KERJA INTERAKTIF (WORKFLOW)
            ========================================= */}
        <section className={`${styles.section} border-t border-[var(--lp-border)]`} id="alur">
          <MotionReveal className={styles.sectionHeading}>
            <p className="landing-eyebrow">Simulasi Alur Kerja</p>
            <h2>Setiap Laporan Memiliki Arah Penanganan yang Pasti.</h2>
            <p>
              Klik tahapan di bawah ini untuk melihat simulasi dinamis bagaimana status tiket
              bergerak dari pelaporan awal hingga diverifikasi tuntas oleh koordinator.
            </p>
          </MotionReveal>

          <div className="mt-10">
            <WorkflowSimulator />
          </div>
        </section>

        {/* =========================================
            SECTION 4: FITUR UNGGULAN (FEATURES BENTO)
            ========================================= */}
        <section className={styles.featureSection} id="fitur">
          <div className={styles.section}>
            <MotionReveal className={styles.sectionHeading}>
              <p className="landing-eyebrow">Fitur & Keandalan</p>
              <h2>Dibangun untuk Operasional Kampus Nyata.</h2>
              <p>
                Sistem tetap teratur dan stabil ketika pekerjaan berpindah tangan, tertunda suku
                cadang, membutuhkan penanganan vendor spesialis, atau perlu uji ulang di lapangan.
              </p>
            </MotionReveal>

            <div className={styles.bento}>
              <MotionReveal className={`${styles.bentoCell} ${styles.bentoPhoto}`}>
                <Image
                  src={teamImage}
                  alt="Koordinator dan teknisi meninjau pekerjaan fasilitas kampus melalui tablet."
                  sizes="(max-width: 767px) 100vw, (max-width: 900px) 50vw, 58vw"
                />
              </MotionReveal>

              <MotionReveal className={`${styles.bentoCell} ${styles.bentoWide}`} delay={0.05}>
                <ArrowsClockwise size={28} weight="duotone" aria-hidden="true" />
                <h3>Penugasan Internal & Vendor Mitra</h3>
                <p>
                  Penugasan ulang atau eskalasi ke vendor pihak ketiga tercatat rapi tanpa menghapus
                  jejak riwayat pengerjaan sebelumnya.
                </p>
              </MotionReveal>

              <MotionReveal
                className={`${styles.bentoCell} ${styles.bentoWide} ${styles.bentoAccent}`}
                delay={0.1}
              >
                <ClockCounterClockwise size={28} weight="duotone" aria-hidden="true" />
                <h3>Audit Trail Append-Only</h3>
                <p>
                  Seluruh log kerja teknisi, catatan kendala, dan keputusan verifikasi tidak dapat
                  dihapus atau diubah diam-diam di database.
                </p>
              </MotionReveal>

              <MotionReveal className={`${styles.bentoCell} ${styles.bentoSmall}`} delay={0.05}>
                <Camera size={28} weight="duotone" aria-hidden="true" />
                <h3>Bukti Foto Privat & Aman</h3>
                <p>
                  Verifikasi magic bytes otomatis dan batas ukuran 2 MB/file menjamin media aman dari
                  malware dan hemat ruang server.
                </p>
              </MotionReveal>

              <MotionReveal
                className={`${styles.bentoCell} ${styles.bentoSmall} ${styles.bentoPattern}`}
                delay={0.1}
              >
                <ShieldCheck size={28} weight="duotone" aria-hidden="true" />
                <h3>Anti-Konflik & Idempotensi</h3>
                <p>
                  Optimistic locking dan HMAC idempotency mencegah duplikasi tiket saat jaringan
                  lambat atau tombol ditekan berulang kali.
                </p>
              </MotionReveal>
            </div>
          </div>
        </section>

        {/* =========================================
            SECTION 5: EKSPLORASI PERAN (ROLES)
            ========================================= */}
        <section className={styles.section} id="peran">
          <MotionReveal className={styles.sectionHeading}>
            <p className="landing-eyebrow">Hak Akses & Tanggung Jawab</p>
            <h2>Pemisahan Wewenang yang Adil & Terukur.</h2>
            <p>
              Setiap pihak hanya mengakses data dan aksi yang menjadi haknya. Pilih peran di bawah
              ini untuk mengeksplorasi wewenang dan batasan keamanannya.
            </p>
          </MotionReveal>

          <div className="mt-10">
            <RoleExplorer />
          </div>
        </section>

        {/* =========================================
            SECTION 6: KEAMANAN & ARSITEKTUR (SECURITY)
            ========================================= */}
        <section className={`${styles.section} ${styles.security}`} id="keamanan">
          <MotionReveal className={styles.securityCopy}>
            <p className="landing-eyebrow">Standar Keamanan Rekayasa</p>
            <h2>Transparan bagi Kolaborasi, Ketat pada Akses.</h2>
            <p>
              Didesain dengan arsitektur enterprise: isolasi sesi least-privilege, validasi skema
              ketat di server, dan enkripsi data berlapis.
            </p>
          </MotionReveal>
          <div className={styles.securityList}>
            <MotionReveal className={styles.securityItem}>
              <UsersThree size={25} weight="duotone" aria-hidden="true" />
              <div>
                <h3>Role-Based Access Control (RBAC)</h3>
                <p>
                  Hak akses diverifikasi di lapisan Route Handler dan diproteksi ganda pada skema
                  privat database PostgreSQL.
                </p>
              </div>
            </MotionReveal>
            <MotionReveal className={styles.securityItem} delay={0.07}>
              <LockKey size={25} weight="duotone" aria-hidden="true" />
              <div>
                <h3>Isolasi Database & Row Level Security</h3>
                <p>
                  Setiap transaksi mengeksekusi actor context spesifik. Pengguna tidak dapat mengintip
                  atau memodifikasi tiket di luar wewenangnya.
                </p>
              </div>
            </MotionReveal>
            <MotionReveal className={styles.securityItem} delay={0.14}>
              <ShieldCheck size={25} weight="duotone" aria-hidden="true" />
              <div>
                <h3>Proteksi Aset Berbasis Waktu</h3>
                <p>
                  Foto bukti pengerjaan dilindungi URL bertandatangan (Signed URL) dengan masa aktif 60
                  detik guna menjaga kerahasiaan institusi.
                </p>
              </div>
            </MotionReveal>
          </div>
        </section>

        {/* =========================================
            SECTION 7: FAQ (TANYA JAWAB UMUM)
            ========================================= */}
        <section className={`${styles.section} border-t border-[var(--lp-border)]`} id="faq">
          <MotionReveal className={styles.sectionHeading}>
            <p className="landing-eyebrow">Bantuan & FAQ</p>
            <h2>Pertanyaan yang Sering Diajukan.</h2>
            <p>
              Berikut adalah jawaban atas pertanyaan umum seputar cara kerja, pelaporan, dan tata
              kelola pemeliharaan fasilitas di SIPEKA.
            </p>
          </MotionReveal>

          <div className="mt-10">
            <FaqAccordion />
          </div>
        </section>

        {/* =========================================
            SECTION 8: CTA PENUTUP
            ========================================= */}
        <section className={styles.ctaWrap} id="mulai">
          <MotionReveal className={styles.cta} amount={0.4}>
            <h2>Wujudkan Fasilitas Kampus yang Nyaman & Terawat.</h2>
            <p>
              Mulai dari laporan pertama Anda hari ini. Daftarkan akun pelapor secara mandiri dan
              pantau perbaikannya secara langsung.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-4">
              <Link className="landing-button landing-button-primary" href="/register">
                Daftar sebagai pelapor <ArrowRight size={18} weight="bold" />
              </Link>
              <Link className="landing-button landing-button-secondary" href="/login">
                Masuk ke akun
              </Link>
            </div>
          </MotionReveal>
        </section>
      </main>

      {/* FOOTER */}
      <footer className={styles.footer}>
        <div className="footer-content">
          <div className="footer-brand">
            <div className="landing-brand">
              <span className="landing-brand-mark" aria-hidden="true">
                <Buildings size={18} weight="bold" />
              </span>
              <span>
                SIPEKA <strong>Campus</strong>
              </span>
            </div>
            <p className="footer-tagline">
              Sistem Informasi Pemeliharaan Fasilitas Kampus terpadu, transparan, dan terverifikasi.
            </p>
          </div>

          <div className="footer-links-grid">
            <div className="footer-links-col">
              <p className="footer-col-title">Navigasi Cepat</p>
              <a href="#beranda">Beranda</a>
              <a href="#tentang">Tentang SIPEKA</a>
              <a href="#alur">Alur Kerja</a>
              <a href="#fitur">Fitur Unggulan</a>
              <a href="#peran">Peran Pengguna</a>
              <a href="#faq">FAQ</a>
            </div>

            <div className="footer-links-col">
              <p className="footer-col-title">Akses Akun</p>
              <Link href="/login">Masuk ke Sistem</Link>
              <Link href="/register">Pendaftaran Pelapor</Link>
              <Link href="/forgot-password">Pemulihan Sandi</Link>
            </div>

            <div className="footer-links-col">
              <p className="footer-col-title">Keandalan Sistem</p>
              <span className="footer-badge">
                <span className="status-dot-active" aria-hidden="true" />
                Operasional Normal
              </span>
              <p className="footer-subtext">PostgreSQL Least-Privilege & Signed Storage</p>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <p>© {new Date().getFullYear()} SIPEKA Campus. Hak cipta dilindungi.</p>
          <p>Dirancang untuk tata kelola pemeliharaan fasilitas kampus yang berintegritas.</p>
        </div>
      </footer>
    </LandingThemeShell>
  );
}
