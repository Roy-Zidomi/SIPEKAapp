"use client";

import {
  CaretDown,
  ClipboardText,
  ClockCounterClockwise,
  ShieldCheck,
  Sparkle,
  UserFocus,
  Wrench,
  Buildings,
  Check,
  LockKey,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

// ==========================================
// 1. WORKFLOW SIMULATOR (SIMULASI ALUR TIKET)
// ==========================================

const workflowSteps = [
  {
    id: "step-1",
    stepNumber: "01",
    status: "SUBMITTED",
    badgeLabel: "Menunggu Triage",
    badgeClass: "badge-info",
    title: "Pelapor Mengajukan Masalah",
    shortDesc: "Pelapor mencatat lokasi spesifik, urgensi, dan bukti foto kondisi awal.",
    actor: "Rani Maulida (Mahasiswa)",
    actorRole: "Pelapor",
    location: "Gedung Rektorat Lt. 3 — Ruang Seminar A",
    category: "HVAC & Pendingin",
    priority: "Menunggu Penilaian",
    activity: "Laporan baru dibuat dengan 2 lampiran foto kompresi aman.",
    actionPrompt: "Tiket otomatis masuk antrean triage koordinator tanpa perantara.",
    statLabel: "Waktu respons awal",
    statValue: "< 15 menit",
  },
  {
    id: "step-2",
    stepNumber: "02",
    status: "ASSIGNED",
    badgeLabel: "Ditugaskan",
    badgeClass: "badge-warning",
    title: "Koordinator Menilai & Menugaskan",
    shortDesc: "Tingkat keparahan dinilai, prioritas ditetapkan, dan pelaksana ditunjuk.",
    actor: "Bambang Sudiro, S.T.",
    actorRole: "Koordinator Fasilitas",
    location: "Gedung Rektorat Lt. 3 — Ruang Seminar A",
    category: "HVAC & Pendingin",
    priority: "CRITICAL (Prioritas Kritis)",
    activity: "Ditugaskan ke Teknisi Internal (Budi Santoso) dengan SLA penanganan segera.",
    actionPrompt: "Satu tiket hanya memiliki 1 penugasan aktif untuk mencegah tumpang tindih.",
    statLabel: "Status Pelaksana",
    statValue: "1 Penugasan Aktif",
  },
  {
    id: "step-3",
    stepNumber: "03",
    status: "IN_PROGRESS",
    badgeLabel: "Sedang Dikerjakan",
    badgeClass: "badge-warning",
    title: "Teknisi Eksekusi & Catat Progres",
    shortDesc: "Teknisi tiba di lokasi, mulai perbaikan, dan mencatat log progres berkala.",
    actor: "Budi Santoso",
    actorRole: "Teknisi Fasilitas",
    location: "Gedung Rektorat Lt. 3 — Ruang Seminar A",
    category: "HVAC & Pendingin",
    priority: "CRITICAL",
    activity: "Pembersihan filter utama selesai. Penggantian kapasitor fan outdoor sedang berlangsung.",
    actionPrompt: "Setiap log kerja tersimpan sebagai append-only data yang tidak dapat dimanipulasi.",
    statLabel: "Work Log Tercatat",
    statValue: "3 Catatan Progres",
  },
  {
    id: "step-4",
    stepNumber: "04",
    status: "CLOSED",
    badgeLabel: "Terverifikasi & Selesai",
    badgeClass: "badge-success",
    title: "Verifikasi Lapangan & Penutupan",
    shortDesc: "Hasil uji dingin dipastikan berfungsi normal sebelum tiket resmi ditutup.",
    actor: "Bambang Sudiro, S.T.",
    actorRole: "Koordinator Fasilitas",
    location: "Gedung Rektorat Lt. 3 — Ruang Seminar A",
    category: "HVAC & Pendingin",
    priority: "CRITICAL",
    activity: "Hasil uji diterima (Suhu stabil di 20°C). Bukti pengetesan valid. Tiket ditutup permanen.",
    actionPrompt: "Tiket tidak bisa ditutup sepihak oleh teknisi; wajib verifikasi koordinator.",
    statLabel: "Hasil Verifikasi",
    statValue: "ACCEPTED (Sah)",
  },
] as const;

export function WorkflowSimulator() {
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const current = workflowSteps[activeStepIndex];

  return (
    <div className="workflow-simulator">
      {/* Step Selector Buttons */}
      <div className="workflow-steps-nav" role="tablist" aria-label="Tahapan Alur Tiket SIPEKA">
        {workflowSteps.map((step, index) => {
          const isActive = index === activeStepIndex;
          return (
            <button
              key={step.id}
              role="tab"
              aria-selected={isActive}
              aria-controls={`step-panel-${step.id}`}
              id={`step-tab-${step.id}`}
              className={`workflow-step-btn ${isActive ? "workflow-step-btn-active" : ""}`}
              onClick={() => setActiveStepIndex(index)}
              type="button"
            >
              <div className="workflow-step-number">{step.stepNumber}</div>
              <div className="workflow-step-info">
                <span className="workflow-step-badge">{step.badgeLabel}</span>
                <span className="workflow-step-title">{step.title}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Dynamic Interactive Card Preview */}
      <div className="workflow-preview-area">
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            id={`step-panel-${current.id}`}
            role="tabpanel"
            aria-labelledby={`step-tab-${current.id}`}
            className="ticket-mockup-card"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* Ticket Card Header */}
            <div className="ticket-card-header">
              <div className="ticket-card-meta">
                <span className="ticket-number">#FF-2026-00042</span>
                <span className={`status-badge-chip ${current.badgeClass}`}>
                  <span className="status-dot" aria-hidden="true" />
                  {current.badgeLabel}
                </span>
              </div>
              <span className="ticket-time-indicator">Tahap {current.stepNumber} dari 04</span>
            </div>

            {/* Ticket Card Title & Details */}
            <div className="ticket-card-body">
              <h4 className="ticket-card-title">
                AC Ruang Seminar A Bocor & Mengeluarkan Asap Tipis
              </h4>
              <p className="ticket-card-location">
                <Buildings size={16} weight="duotone" aria-hidden="true" />
                {current.location}
              </p>

              {/* Data Grid */}
              <div className="ticket-data-grid">
                <div className="ticket-data-cell">
                  <span className="ticket-data-label">Kategori</span>
                  <span className="ticket-data-value">{current.category}</span>
                </div>
                <div className="ticket-data-cell">
                  <span className="ticket-data-label">Prioritas</span>
                  <span className="ticket-data-value font-semibold text-[var(--lp-accent)]">
                    {current.priority}
                  </span>
                </div>
                <div className="ticket-data-cell">
                  <span className="ticket-data-label">Penanggung Jawab</span>
                  <span className="ticket-data-value">
                    {current.actor} <small>({current.actorRole})</small>
                  </span>
                </div>
                <div className="ticket-data-cell">
                  <span className="ticket-data-label">{current.statLabel}</span>
                  <span className="ticket-data-value font-bold text-[var(--lp-accent)]">
                    {current.statValue}
                  </span>
                </div>
              </div>

              {/* Live Activity Box */}
              <div className="ticket-activity-box">
                <div className="activity-box-header">
                  <ClockCounterClockwise size={16} weight="bold" />
                  <span>Aktivitas di Tahap Ini:</span>
                </div>
                <p className="activity-box-desc">{current.activity}</p>
                <div className="activity-box-footer">
                  <Sparkle size={15} weight="fill" className="text-[var(--lp-accent)]" />
                  <span>{current.actionPrompt}</span>
                </div>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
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
    badgeText: "Registrasi Mandiri Langsung",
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
    badgeText: "Kewenangan Triage & Verifikasi",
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
    badgeText: "Eksekusi & Bukti Pekerjaan",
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
    badgeText: "Master Data & Keamanan",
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
            <div className="role-badge-row">
              <span className="role-chip">
                <IconComponent size={18} weight="duotone" />
                {currentRole.name}
              </span>
              <span className="role-status-badge">{currentRole.badgeText}</span>
            </div>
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
      "Saat membuat laporan, pelapor dapat mencentang indikator 'Urgensi Mendesak'. Laporan tersebut akan otomatis ditandai di antrean koordinator dan diberi prioritas CRITICAL untuk penanganan teknisi sesegera mungkin.",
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
      "SIPEKA memiliki tahap verifikasi ketat. Jika hasil perbaikan dinilai belum memuaskan oleh koordinator, tiket tidak akan ditutup melainkan dikembalikan (RETURNED) ke teknisi untuk dikerjakan ulang hingga tuntas dan teruji.",
  },
  {
    id: "faq-6",
    question: "Apakah saya bisa memantau perkembangan perbaikan secara transparan?",
    answer:
      "Ya! Pelapor dapat membuka detail tiket kapan saja untuk melihat status terbaru, catatan kerja berkala (work log) dari teknisi di lapangan, perkiraan waktu selesai, serta percakapan klarifikasi jika diperlukan.",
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
