"use client";

import {
  CaretDown,
  CheckCircle,
  ClipboardText,
  ShieldCheck,
  UserFocus,
  Wrench,
  Check,
  LockKey,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

// ==========================================
// 1. WORKFLOW PROCESS GRID (ALUR KERJA TERPADU)
// ==========================================

const workflowSteps = [
  {
    id: "step-1",
    stepNumber: "01",
    status: "SUBMITTED",
    title: "Pelaporan Kerusakan",
    desc: "Pelapor mencatat lokasi spesifik (Gedung & Ruangan), tingkat urgensi, serta melampirkan foto bukti fisik awal.",
    actor: "Pelapor (Mahasiswa & Staf)",
    keyRule: "Laporan masuk otomatis ke antrean triage tanpa surat pengantar manual",
    icon: ClipboardText,
  },
  {
    id: "step-2",
    stepNumber: "02",
    status: "ASSIGNED",
    title: "Penilaian & Penugasan",
    desc: "Koordinator menilai keparahan, menetapkan prioritas (Rendah s/d Kritis), dan menugaskan teknisi internal atau vendor.",
    actor: "Koordinator Fasilitas",
    keyRule: "Tepat satu penugasan aktif untuk mencegah duplikasi penanganan di lapangan",
    icon: UserFocus,
  },
  {
    id: "step-3",
    stepNumber: "03",
    status: "IN_PROGRESS",
    title: "Eksekusi & Catatan Kerja",
    desc: "Teknisi tiba di lokasi, mulai perbaikan, menulis catatan pekerjaan secara berkala, dan melaporkan kendala suku cadang jika tertahan.",
    actor: "Teknisi Internal / Vendor",
    keyRule: "Seluruh catatan progres hanya dapat ditambah, tidak dapat diubah atau dihapus",
    icon: Wrench,
  },
  {
    id: "step-4",
    stepNumber: "04",
    status: "CLOSED",
    title: "Verifikasi & Penutupan",
    desc: "Hasil uji fungsi dipastikan normal di lokasi sebelum koordinator menyetujui laporan untuk ditutup secara permanen.",
    actor: "Koordinator Fasilitas",
    keyRule: "Hasil wajib diterima pada verifikasi lapangan; laporan tidak bisa ditutup sepihak",
    icon: CheckCircle,
  },
] as const;

export function WorkflowSimulator() {
  const [activeStep, setActiveStep] = useState<string>("step-1");

  return (
    <div className="workflow-process-wrap">
      <div className="workflow-process-grid">
        {workflowSteps.map((step) => {
          const Icon = step.icon;
          const isSelected = activeStep === step.id;
          return (
            <motion.div
              key={step.id}
              className={`workflow-process-card ${isSelected ? "workflow-process-card-active" : ""}`}
              onClick={() => setActiveStep(step.id)}
              whileHover={{ y: -4 }}
              transition={{ duration: 0.2 }}
            >
              <div className="process-card-header">
                <span className="process-card-number">{step.stepNumber}</span>
              </div>

              <div className="process-card-icon" aria-hidden="true">
                <Icon size={26} weight="duotone" />
              </div>

              <h3 className="process-card-title">{step.title}</h3>
              <p className="process-card-desc">{step.desc}</p>

              <div className="process-card-footer">
                <div className="process-meta-item">
                  <span className="process-meta-label">Pelaksana</span>
                  <span className="process-meta-val">{step.actor}</span>
                </div>
                <div className="process-meta-rule">
                  <Check size={14} weight="bold" className="text-[var(--lp-accent)] shrink-0 mt-0.5" />
                  <span>{step.keyRule}</span>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

// ==========================================
// 2. ROLE EXPLORER (4 PERAN PENGGUNA)
// ==========================================

const rolesData = [
  {
    id: "reporter",
    name: "Pelapor (Reporter)",
    roleSubtitle: "Mahasiswa, Dosen, & Tenaga Kependidikan",
    icon: ClipboardText,
    summary:
      "Siapa saja civitas kampus dapat melaporkan kendala fasilitas dengan cepat, melampirkan foto bukti kondisi awal, dan memantau progres tanpa birokrasi berbelit.",
    features: [
      "Registrasi mandiri instan langsung membuat sesi aktif tanpa OTP berbelit",
      "Pemilihan lokasi presisi: Gedung, Ruangan, dan Aset Fasilitas spesifik",
      "Unggah bukti foto privat berkecepatan tinggi dengan kompresi otomatis",
      "Interaksi langsung melalui kolom komentar klarifikasi tiket",
      "Hak membatalkan tiket sendiri jika masalah sudah teratasi",
    ],
    boundary:
      "Pelapor tidak dapat mengubah prioritas atau merekayasa status tiket secara sepihak.",
  },
  {
    id: "coordinator",
    name: "Koordinator Fasilitas",
    roleSubtitle: "Pengawas Operasional & Penjamin Mutu",
    icon: UserFocus,
    summary:
      "Pusat kendali penanganan kerusakan. Menilai urgensi, mengelompokkan kategori, menugaskan teknisi atau vendor eksternal, dan memverifikasi kualitas pekerjaan sebelum tiket ditutup.",
    features: [
      "Triage cepat: klasifikasi kategori masalah dan penetapan prioritas (Low s/d Critical)",
      "Penugasan ganda: teknisi internal universitas atau mitra vendor pihak ketiga",
      "Pencatatan personel lapangan vendor eksternal untuk akuntabilitas institusi",
      "Hak veto verifikasi: menolak (RETURN) hasil kerja yang belum memenuhi standar",
      "Satu-satunya peran operasional yang sah menutup tiket ke status CLOSED",
    ],
    boundary:
      "Koordinator tidak dapat menghapus log riwayat pengerjaan yang telah dicatat teknisi.",
  },
  {
    id: "technician",
    name: "Teknisi Lapangan",
    roleSubtitle: "Tim Pemeliharaan Internal & Vendor",
    icon: Wrench,
    summary:
      "Fokus pada pekerjaan fisik di lokasi. Menerima tiket yang ditugaskan, memperbarui status pengerjaan, mencatat hambatan suku cadang, dan mengajukan resolusi hasil perbaikan.",
    features: [
      "Daftar tugas terfokus: hanya menampilkan tiket yang menjadi tanggung jawabnya",
      "Kontrol status kerja: Memulai (START), Menunda (WAIT), dan Melanjutkan (RESUME)",
      "Pencatatan Work Log kronologis untuk setiap tindakan yang diambil di lokasi",
      "Pengajuan resolusi hasil: ringkasan tindakan, hasil uji kelayakan, dan foto perbaikan",
      "Perlindungan data: teknisi yang sedang memegang tugas aktif tidak dapat dinonaktifkan",
    ],
    boundary:
      "Teknisi tidak dapat menutup tiket sendiri; harus melewati verifikasi koordinator.",
  },
  {
    id: "admin",
    name: "Administrator Sistem",
    roleSubtitle: "Tata Kelola Akun & Master Data",
    icon: ShieldCheck,
    summary:
      "Menjaga integritas data referensi seluruh kampus, mulai dari struktur gedung, ruangan, inventaris fasilitas, vendor, hingga manajemen hak akses pengguna.",
    features: [
      "Manajemen data induk gedung, ruangan, dan kategori fasilitas seluruh kampus",
      "Pengelolaan akun staf operasional (Koordinator, Teknisi internal, dan Admin)",
      "Pengaturan batas kapasitas penyimpanan dan parameter layanan operasional",
      "Pencegahan penghapusan tidak aman: data dinonaktifkan (is_active) demi integritas audit",
      "Proteksi akun kunci: admin terakhir pada sistem tidak dapat dihapus/dinonaktifkan",
    ],
    boundary:
      "Admin tidak memiliki hak campur tangan operasional pada tiket lapangan secara sepihak.",
  },
] as const;

export function RoleExplorer() {
  const [activeRoleId, setActiveRoleId] = useState<string>("reporter");
  const currentRole = rolesData.find((r) => r.id === activeRoleId) ?? rolesData[0];
  const IconComponent = currentRole.icon;

  return (
    <div className="role-explorer">
      {/* Role Navigation Tabs */}
      <div className="role-tabs-nav" role="tablist" aria-label="Eksplorasi Peran Pengguna SIPEKA">
        {rolesData.map((role) => {
          const isActive = role.id === activeRoleId;
          const RoleIcon = role.icon;
          return (
            <button
              key={role.id}
              role="tab"
              aria-selected={isActive}
              aria-controls={`role-panel-${role.id}`}
              id={`role-tab-${role.id}`}
              className={`role-tab-btn ${isActive ? "role-tab-btn-active" : ""}`}
              onClick={() => setActiveRoleId(role.id)}
              type="button"
            >
              <span className="role-tab-icon" aria-hidden="true">
                <RoleIcon size={20} weight={isActive ? "fill" : "duotone"} />
              </span>
              <span className="role-tab-name">{role.name.split(" ")[0]}</span>
            </button>
          );
        })}
      </div>

      {/* Role Content Card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentRole.id}
          id={`role-panel-${currentRole.id}`}
          role="tabpanel"
          aria-labelledby={`role-tab-${currentRole.id}`}
          className="role-card-content"
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={{ duration: 0.28, ease: "easeOut" }}
        >
          <div className="role-card-header">
            <h3 className="role-chip">
              <IconComponent size={22} weight="duotone" />
              {currentRole.name}
            </h3>
            <p className="role-subtitle">{currentRole.roleSubtitle}</p>
            <p className="role-summary">{currentRole.summary}</p>
          </div>

          <div className="role-card-details">
            <p className="role-features-heading">Kewenangan & Fitur Utama:</p>
            <ul className="role-features-list">
              {currentRole.features.map((feature) => (
                <li key={feature} className="role-feature-item">
                  <span className="feature-check-icon" aria-hidden="true">
                    <Check size={14} weight="bold" />
                  </span>
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            <div className="role-boundary-box">
              <LockKey size={18} weight="bold" className="role-boundary-icon" aria-hidden="true" />
              <div>
                <strong>Batas Keamanan & Pemisahan Tugas:</strong>
                <p>{currentRole.boundary}</p>
              </div>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ==========================================
// 3. FAQ ACCORDION (TANYA JAWAB UMUM)
// ==========================================

const faqItems = [
  {
    id: "faq-1",
    question: "Siapa saja yang dapat membuat laporan kerusakan di SIPEKA?",
    answer:
      "Seluruh civitas akademika—baik mahasiswa aktif, dosen, asisten laboratorium, maupun tenaga kependidikan—dapat mendaftar mandiri secara langsung melalui halaman registrasi tanpa proses birokrasi yang panjang. Setelah mendaftar, Anda langsung memiliki akses untuk melapor.",
  },
  {
    id: "faq-2",
    question: "Bagaimana jika fasilitas yang rusak sangat mendesak atau berbahaya?",
    answer:
      "Saat membuat laporan, pelapor dapat mencentang 'Terindikasi mendesak' dan menjelaskan bahayanya. Koordinator menentukan prioritas akhir saat triage; laporan berprioritas Kritis ditangani teknisi sesegera mungkin.",
  },
  {
    id: "faq-3",
    question: "Apakah pelapor wajib menyertakan foto saat melapor?",
    answer:
      "Foto bersifat opsional namun sangat dianjurkan. Foto membantu koordinator dan teknisi mendiagnosis peralatan atau suku cadang yang perlu dibawa ke lokasi. Semua foto yang diunggah disimpan di penyimpanan privat terenkripsi dan diverifikasi anti-malware secara otomatis.",
  },
  {
    id: "faq-4",
    question: "Apa bedanya perbaikan oleh teknisi internal dengan vendor eksternal?",
    answer:
      "Kerusakan umum biasanya ditangani oleh staf teknisi internal universitas. Namun untuk fasilitas spesifik (seperti lift, genset utama, atau instalasi AC chiller berkapasitas besar), koordinator dapat menugaskan vendor resmi rekanan. Seluruh proses tetap tercatat di SIPEKA dengan nama penanggung jawab yang jelas.",
  },
  {
    id: "faq-5",
    question: "Apa yang terjadi jika perbaikan teknisi belum tuntas atau rusak kembali?",
    answer:
      "SIPEKA memiliki tahap verifikasi ketat. Jika hasil perbaikan dinilai belum memuaskan oleh koordinator, laporan tidak akan ditutup melainkan dikembalikan ke teknisi untuk dikerjakan ulang hingga tuntas dan teruji.",
  },
  {
    id: "faq-6",
    question: "Apakah saya bisa memantau perkembangan perbaikan secara transparan?",
    answer:
      "Ya! Pelapor dapat membuka detail laporan kapan saja untuk melihat status terbaru, catatan pekerjaan berkala dari teknisi di lapangan, target waktu selesai, serta percakapan klarifikasi jika diperlukan.",
  },
] as const;

export function FaqAccordion() {
  const [openId, setOpenId] = useState<string | null>("faq-1");

  function toggle(id: string) {
    setOpenId((prev) => (prev === id ? null : id));
  }

  return (
    <div className="faq-accordion-wrap">
      {faqItems.map((item) => {
        const isOpen = openId === item.id;
        return (
          <div key={item.id} className={`faq-item ${isOpen ? "faq-item-open" : ""}`}>
            <button
              type="button"
              className="faq-question-btn"
              onClick={() => toggle(item.id)}
              aria-expanded={isOpen}
              aria-controls={`faq-answer-${item.id}`}
              id={`faq-btn-${item.id}`}
            >
              <span className="faq-question-text">{item.question}</span>
              <span
                className={`faq-icon-wrapper ${isOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              >
                <CaretDown size={18} weight="bold" />
              </span>
            </button>

            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  id={`faq-answer-${item.id}`}
                  role="region"
                  aria-labelledby={`faq-btn-${item.id}`}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                  className="faq-answer-collapse"
                >
                  <p className="faq-answer-text">{item.answer}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}
