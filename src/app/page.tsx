import {
  ArrowsClockwise,
  Camera,
  CheckCircle,
  ClipboardText,
  ClockCounterClockwise,
  LockKey,
  ShieldCheck,
  UserFocus,
  UsersThree,
  Wrench,
} from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import teamImage from "../../public/fixflow-team-workflow.webp";
import styles from "@/app/landing.module.css";
import { LandingThemeShell } from "@/components/landing/landing-theme-shell";
import { HeroActions, HeroCopy, HeroCopyItem, HeroVisual, MotionReveal } from "@/components/landing/motion-elements";

export const metadata: Metadata = {
  title: "Pelaporan Fasilitas Kampus",
  description: "Hubungkan pelapor, koordinator, teknisi, dan vendor dalam satu alur pemeliharaan fasilitas yang tercatat dan terverifikasi.",
};

const workflow = [
  {
    icon: ClipboardText,
    title: "Pelapor memberi konteks",
    body: "Lokasi, fasilitas, urgensi, dan bukti awal tercatat sejak laporan dibuat.",
  },
  {
    icon: UserFocus,
    title: "Koordinator menentukan arah",
    body: "Informasi diperiksa, prioritas ditetapkan, lalu pekerjaan diberikan kepada pihak yang tepat.",
  },
  {
    icon: Wrench,
    title: "Teknisi mencatat pekerjaan",
    body: "Progres, kendala, tindakan, dan hasil pengujian tersimpan pada laporan yang sama.",
  },
  {
    icon: CheckCircle,
    title: "Hasil diverifikasi",
    body: "Laporan hanya ditutup setelah koordinator menerima bukti dan hasil pekerjaan.",
  },
] as const;

export default function HomePage() {
  return (
    <LandingThemeShell>
      <main className={styles.main}>
        <section className={styles.hero}>
          <HeroCopy>
            <HeroCopyItem>
              <p className="landing-eyebrow">Operasi fasilitas, satu alur</p>
            </HeroCopyItem>
            <HeroCopyItem>
              <h1 className="landing-hero-title">
                <span>Lapor fasilitas.</span>
                <span>Tindak tepat.</span>
              </h1>
            </HeroCopyItem>
            <HeroCopyItem>
              <p className="landing-hero-copy">Hubungkan pelapor, koordinator, teknisi, dan vendor dalam satu alur yang tercatat dan terverifikasi.</p>
            </HeroCopyItem>
            <HeroCopyItem>
              <HeroActions />
            </HeroCopyItem>
          </HeroCopy>
          <HeroVisual />
        </section>

        <MotionReveal className={styles.metrics} amount={0.5}>
          <div className={styles.metric}>
            <strong>4 peran</strong>
            <span>Bekerja dalam batas akses yang jelas</span>
          </div>
          <div className={styles.metric}>
            <strong>Internal atau vendor</strong>
            <span>Penugasan tetap memiliki riwayat</span>
          </div>
          <div className={styles.metric}>
            <strong>Ditutup setelah verifikasi</strong>
            <span>Hasil pekerjaan tidak berhenti di klaim</span>
          </div>
        </MotionReveal>

        <section className={styles.section} id="alur">
          <MotionReveal className={styles.sectionHeading}>
            <h2>Setiap laporan punya arah yang jelas.</h2>
            <p>Dari temuan awal sampai hasil diterima, setiap perpindahan tanggung jawab tetap dapat ditelusuri.</p>
          </MotionReveal>
          <div className={styles.workflow}>
            <MotionReveal className={styles.workflowAside}>
              <p>FixFlow Campus memberi setiap peran informasi yang dibutuhkan, tanpa membuka data yang tidak relevan.</p>
            </MotionReveal>
            <div className={styles.workflowList}>
              {workflow.map((item, index) => {
                const Icon = item.icon;
                return (
                  <MotionReveal className={styles.workflowItem} delay={index * 0.07} key={item.title}>
                    <span className={styles.workflowIcon} aria-hidden="true"><Icon size={23} weight="duotone" /></span>
                    <div>
                      <h3>{item.title}</h3>
                      <p>{item.body}</p>
                    </div>
                  </MotionReveal>
                );
              })}
            </div>
          </div>
        </section>

        <section className={styles.featureSection} id="fitur">
          <div className={styles.section}>
            <MotionReveal className={styles.sectionHeading}>
              <h2>Dibangun untuk pekerjaan yang benar-benar terjadi.</h2>
              <p>Alur tetap rapi ketika pekerjaan berpindah tangan, tertunda, membutuhkan vendor, atau perlu dikembalikan.</p>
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
                <h3>Penugasan tanpa kehilangan histori</h3>
                <p>Tim internal, vendor, dan penugasan ulang berada dalam rantai tanggung jawab yang sama.</p>
              </MotionReveal>
              <MotionReveal className={`${styles.bentoCell} ${styles.bentoWide} ${styles.bentoAccent}`} delay={0.1}>
                <ClockCounterClockwise size={28} weight="duotone" aria-hidden="true" />
                <h3>Riwayat yang dapat dijelaskan</h3>
                <p>Status, komentar, pekerjaan, dan keputusan verifikasi tersusun berdasarkan waktu.</p>
              </MotionReveal>
              <MotionReveal className={`${styles.bentoCell} ${styles.bentoSmall}`} delay={0.05}>
                <Camera size={28} weight="duotone" aria-hidden="true" />
                <h3>Bukti kerja privat</h3>
                <p>Lampiran dibatasi, divalidasi, dan dibagikan melalui akses sementara.</p>
              </MotionReveal>
              <MotionReveal className={`${styles.bentoCell} ${styles.bentoSmall} ${styles.bentoPattern}`} delay={0.1}>
                <ShieldCheck size={28} weight="duotone" aria-hidden="true" />
                <h3>Konflik dicegah</h3>
                <p>Versi data dan idempotency menjaga percobaan ulang tetap aman.</p>
              </MotionReveal>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.security}`} id="keamanan">
          <MotionReveal className={styles.securityCopy}>
            <h2>Terbuka untuk kolaborasi. Ketat pada akses.</h2>
            <p>Setiap peran melihat dan mengubah data sesuai tanggung jawabnya, sampai ke tingkat objek.</p>
          </MotionReveal>
          <div className={styles.securityList}>
            <MotionReveal className={styles.securityItem}>
              <UsersThree size={25} weight="duotone" aria-hidden="true" />
              <div><h3>Akses berbasis peran</h3><p>Pelapor, koordinator, teknisi, dan administrator memiliki kewenangan berbeda.</p></div>
            </MotionReveal>
            <MotionReveal className={styles.securityItem} delay={0.07}>
              <LockKey size={25} weight="duotone" aria-hidden="true" />
              <div><h3>Isolasi data di database</h3><p>Row Level Security membatasi ticket dan aktivitas berdasarkan aktor yang sedang masuk.</p></div>
            </MotionReveal>
            <MotionReveal className={styles.securityItem} delay={0.14}>
              <ClockCounterClockwise size={25} weight="duotone" aria-hidden="true" />
              <div><h3>Jejak perubahan</h3><p>Perubahan penting tersimpan sebagai histori dan log aktivitas yang tidak mudah diubah.</p></div>
            </MotionReveal>
          </div>
        </section>

        <section className={styles.ctaWrap}>
          <MotionReveal className={styles.cta} amount={0.4}>
            <h2>Mulai dari laporan pertama.</h2>
            <p>Daftar sebagai Pelapor dan langsung buat laporan pertama. OTP email hanya digunakan untuk pemulihan kata sandi.</p>
            <Link href="/register">Daftar sebagai pelapor</Link>
          </MotionReveal>
        </section>
      </main>

      <footer className={styles.footer}>
        <strong>FixFlow Campus</strong>
        <span>Sistem pemeliharaan fasilitas kampus yang dapat ditelusuri.</span>
      </footer>
    </LandingThemeShell>
  );
}
