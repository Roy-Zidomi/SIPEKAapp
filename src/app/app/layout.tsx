import Link from "next/link";

import { AnnouncementBanner } from "@/components/announcements/announcement-views";
import { MobileNav, NavLinks, type NavItem } from "@/components/app/app-navigation";
import { LogoutButton } from "@/components/auth/logout-button";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { ThemeSwitch } from "@/components/theme/theme-switch";
import { requirePageActor } from "@/lib/auth/actor";
import { requestThemeChoice } from "@/lib/theme-server";
import { withActorTransaction } from "@/lib/db/transaction";
import { roleLabels } from "@/lib/labels";
import { currentAnnouncements } from "@/modules/announcements/service";
import { getActorAvatarUrl } from "@/modules/profile/service";

export const dynamic = "force-dynamic";

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "U"
  );
}

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const actor = await requirePageActor();
  const theme = await requestThemeChoice();
  const now = new Date();
  const [avatarUrl, { unreadNotificationCount, announcements }] = await Promise.all([
    getActorAvatarUrl(actor.id),
    withActorTransaction(actor, async (tx) => {
      const rows = await tx<Array<{ count: number }>>`select count(*)::int as count from app.notifications where not is_read`;
      return {
        unreadNotificationCount: Number(rows[0]?.count ?? 0),
        // Planned work shows a day ahead, so people can prepare for it.
        announcements: await currentAnnouncements(tx, { now, upcomingWithinHours: 24 }),
      };
    }),
  ]);
  const navigation: NavItem[] = [
    { href: "/app", label: "Ringkasan" },
    ...(actor.role !== "ADMIN" ? [{ href: "/app/tickets", label: "Laporan" }] : []),
    ...(actor.role === "REPORTER" ? [{ href: "/app/tickets/new", label: "Buat laporan" }] : []),
    ...(actor.role !== "ADMIN" ? [{ href: "/app/helpdesk", label: "Helpdesk" }] : []),
    { href: "/app/readiness", label: "Kesiapan ruang" },
    { href: "/app/announcements", label: "Pengumuman" },
    ...(actor.role === "REPORTER" || actor.role === "ADMIN" ? [{ href: "/app/bookings", label: "Booking" }] : []),
    ...(actor.role === "REPORTER" || actor.role === "ADMIN" ? [{ href: "/app/loans", label: "Peminjaman" }] : []),
    { href: "/app/notifications", label: unreadNotificationCount ? `Notifikasi (${unreadNotificationCount})` : "Notifikasi" },
    ...(actor.role === "ADMIN" ? [{ href: "/app/admin", label: "Administrasi" }] : []),
    ...(actor.role === "ADMIN" ? [{ href: "/app/admin/services", label: "Layanan" }] : []),
    ...(actor.role === "ADMIN" ? [{ href: "/app/admin/activity", label: "Log aktivitas" }] : []),
    ...(actor.role === "COORDINATOR" || actor.role === "ADMIN" ? [{ href: "/app/exports", label: "Ekspor data" }] : []),
  ];

  // Rendered in the sidebar and in the mobile drawer, so each copy needs its own id.
  const quickSearch = (id: string) => actor.role !== "ADMIN" ? (
    <form action="/app/search" className="mt-5" role="search">
      <label className="sr-only" htmlFor={id}>Cari laporan</label>
      <input className="form-control" id={id} maxLength={100} name="q" placeholder="Cari laporan…" type="search" />
    </form>
  ) : null;

  const accountActions = (
    <>
      <Link
        className="sidebar-user-card"
        href="/app/profile"
        title="Lihat detail profil"
      >
        <div className="sidebar-avatar">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt={`Foto profil ${actor.displayName}`}
            />
          ) : (
            <span>{initials(actor.displayName)}</span>
          )}
        </div>
        <div className="sidebar-user-info">
          <p className="sidebar-user-name">{actor.displayName}</p>
          <p className="sidebar-user-role">{roleLabels[actor.role]}</p>
        </div>
      </Link>
      <ThemeSwitch />
      <LogoutButton />
    </>
  );

  return (
    <ThemeProvider className="app-shell" initial={theme}>
      <aside className="app-sidebar">
        <div>
          <Link className="brand" href="/app">SIPEKA <span>Campus</span></Link>
          {quickSearch("quick-search")}
          <p className="mt-7 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--foreground-muted)]">Navigasi</p>
          <nav className="mt-3 grid gap-1" aria-label="Navigasi utama">
            <NavLinks items={navigation} />
          </nav>
        </div>
        <div className="sidebar-bottom">{accountActions}</div>
      </aside>
      <div className="min-w-0">
        <header className="mobile-header">
          <div className="flex items-center gap-1">
            <MobileNav items={navigation} footer={accountActions} search={quickSearch("quick-search-mobile")} />
            <Link className="brand" href="/app">SIPEKA</Link>
          </div>
          <div className="flex items-center gap-3">
            <Link
              className="flex items-center gap-2 text-sm font-semibold hover:text-[var(--accent-strong)]"
              href="/app/profile"
              title="Lihat detail profil"
            >
              <div className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border)] bg-[var(--accent-soft)] text-[10px] font-bold text-[var(--accent-strong)]">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    className="size-full object-cover"
                    src={avatarUrl}
                    alt={`Foto profil ${actor.displayName}`}
                  />
                ) : (
                  <span>{initials(actor.displayName)}</span>
                )}
              </div>
              <span className="hidden sm:inline">{actor.displayName}</span>
            </Link>
            <span className="status-chip">{roleLabels[actor.role]}</span>
          </div>
        </header>
        <main className="app-content"><AnnouncementBanner items={announcements} now={now.toISOString()} />{children}</main>
      </div>
    </ThemeProvider>
  );
}
