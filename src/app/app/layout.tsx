import Link from "next/link";

import { LogoutButton } from "@/components/auth/logout-button";
import { requirePageActor } from "@/lib/auth/actor";

export const dynamic = "force-dynamic";

const roleLabels = {
  REPORTER: "Pelapor",
  COORDINATOR: "Koordinator",
  TECHNICIAN: "Teknisi",
  ADMIN: "Administrator",
} as const;

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const actor = await requirePageActor();
  const navigation = [
    { href: "/app", label: "Ringkasan" },
    ...(actor.role !== "ADMIN" ? [{ href: "/app/tickets", label: "Laporan" }] : []),
    ...(actor.role === "REPORTER" ? [{ href: "/app/tickets/new", label: "Buat laporan" }] : []),
    ...(actor.role === "ADMIN" ? [{ href: "/app/admin", label: "Administrasi" }] : []),
    { href: "/app/profile", label: "Profil" },
  ];

  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <div>
          <Link className="brand" href="/app">FixFlow <span>Campus</span></Link>
          <p className="mt-7 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--foreground-muted)]">Navigasi</p>
          <nav className="mt-3 grid gap-1" aria-label="Navigasi utama">
            {navigation.map((item) => <Link className="nav-link" href={item.href} key={item.href}>{item.label}</Link>)}
          </nav>
        </div>
        <div className="border-t border-[var(--border)] pt-4">
          <Link className="truncate text-sm font-semibold hover:text-[var(--accent-strong)]" href="/app/profile">{actor.displayName}</Link>
          <p className="mb-3 mt-1 text-xs text-[var(--foreground-muted)]">{roleLabels[actor.role]}</p>
          <LogoutButton />
        </div>
      </aside>
      <div className="min-w-0">
        <header className="mobile-header">
          <Link className="brand" href="/app">FixFlow</Link>
          <div className="flex items-center gap-3"><Link className="text-sm font-semibold text-[var(--accent-strong)]" href="/app/profile">Profil</Link><span className="status-chip">{roleLabels[actor.role]}</span></div>
        </header>
        <main className="app-content">{children}</main>
      </div>
    </div>
  );
}
