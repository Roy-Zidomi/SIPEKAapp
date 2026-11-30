import Link from "next/link";

import { announcementBadgeClass, announcementTiming } from "@/components/announcements/announcement-views";
import { Brand, MobileNav, NavLinks, type NavItem } from "@/components/app/app-navigation";
import { NotificationBell, type BellAnnouncement, type BellNotification } from "@/components/app/notification-bell";
import { LogoutButton } from "@/components/auth/logout-button";
import { SidebarToggle } from "@/components/theme/sidebar-toggle";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { ThemeSwitch } from "@/components/theme/theme-switch";
import { requirePageActor } from "@/lib/auth/actor";
import { requestSidebarState, requestThemeChoice } from "@/lib/theme-server";
import { withActorTransaction } from "@/lib/db/transaction";
import { roleLabels } from "@/lib/labels";
import { announcementKindLabels, announcementScope } from "@/modules/announcements/model";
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
  const [theme, sidebar] = await Promise.all([requestThemeChoice(), requestSidebarState()]);
  const now = new Date();
  const [avatarUrl, { unreadNotificationCount, announcements, latestNotifications }] = await Promise.all([
    getActorAvatarUrl(actor.id),
    withActorTransaction(actor, async (tx) => {
      const rows = await tx<Array<{ count: number }>>`select count(*)::int as count from app.notifications where not is_read`;
      const latest = await tx<Array<Omit<BellNotification, "created_at"> & { created_at: Date }>>`
        select id, title, body, action_url, is_read, created_at
        from app.notifications
        order by created_at desc, id desc
        limit 8
      `;
      return {
        unreadNotificationCount: Number(rows[0]?.count ?? 0),
        // Planned work shows a day ahead, so people can prepare for it.
        announcements: await currentAnnouncements(tx, { now, upcomingWithinHours: 24 }),
        latestNotifications: latest.map((row) => ({ ...row, created_at: row.created_at.toISOString() })),
      };
    }),
  ]);
  const bellAnnouncements: BellAnnouncement[] = announcements.map((item) => ({
    id: item.id,
    title: item.title,
    kindLabel: announcementKindLabels[item.kind],
    badgeClass: announcementBadgeClass[item.kind],
    meta: `${announcementScope(item)} · ${announcementTiming(item, now)}`,
  }));
  // Rendered in the desktop top bar and in the mobile header; only one is visible.
  const bell = (idSuffix: string) => (
    <NotificationBell announcements={bellAnnouncements} idSuffix={idSuffix} notifications={latestNotifications} unreadCount={unreadNotificationCount} />
  );
  const navigation: NavItem[] = [
    { href: "/app", label: "Ringkasan", icon: "dashboard" },
    ...(actor.role !== "ADMIN" ? [{ href: "/app/tickets", label: "Laporan", icon: "tickets" } as const] : []),
    ...(actor.role === "REPORTER" ? [{ href: "/app/tickets/new", label: "Buat laporan", icon: "newTicket" } as const] : []),
    ...(actor.role !== "ADMIN" ? [{ href: "/app/helpdesk", label: "Helpdesk", icon: "helpdesk" } as const] : []),
    { href: "/app/readiness", label: "Kesiapan ruang", icon: "readiness" },
    { href: "/app/announcements", label: "Pengumuman", icon: "announcements" },
    ...(actor.role === "REPORTER" || actor.role === "ADMIN" ? [{ href: "/app/bookings", label: "Booking", icon: "bookings" } as const] : []),
    ...(actor.role === "REPORTER" || actor.role === "ADMIN" ? [{ href: "/app/loans", label: "Peminjaman", icon: "loans" } as const] : []),
    { href: "/app/notifications", label: "Notifikasi", icon: "notifications", count: unreadNotificationCount },
    ...(actor.role === "ADMIN" ? [{ href: "/app/admin", label: "Administrasi", icon: "accounts" } as const] : []),
    ...(actor.role === "ADMIN" ? [{ href: "/app/admin/services", label: "Layanan", icon: "services" } as const] : []),
    ...(actor.role === "ADMIN" ? [{ href: "/app/admin/activity", label: "Log aktivitas", icon: "activity" } as const] : []),
    ...(actor.role === "COORDINATOR" || actor.role === "ADMIN" ? [{ href: "/app/exports", label: "Ekspor data", icon: "exports" } as const] : []),
  ];

  // Rendered in the sidebar and in the mobile drawer, so each copy needs its own id.
  const quickSearch = (id: string) => actor.role !== "ADMIN" ? (
    <form action="/app/search" className="quick-search mt-5" role="search">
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
    <ThemeProvider className="app-shell" initial={theme} initialSidebar={sidebar}>
      <aside className="app-sidebar">
        <div>
          <div className="sidebar-head">
            <Link aria-label="SIPEKA Campus, ringkasan" className="brand" href="/app" title="SIPEKA Campus"><Brand /></Link>
            <SidebarToggle />
          </div>
          {quickSearch("quick-search")}
          <p className="sidebar-section-label">Navigasi</p>
          <nav className="mt-2 grid gap-1" aria-label="Navigasi utama">
            <NavLinks items={navigation} />
          </nav>
        </div>
        <div className="sidebar-bottom">{accountActions}</div>
      </aside>
      <div className="min-w-0">
        <header className="mobile-header">
          <div className="flex items-center gap-1">
            <MobileNav items={navigation} footer={accountActions} search={quickSearch("quick-search-mobile")} />
            <Link aria-label="SIPEKA Campus, ringkasan" className="brand" href="/app"><Brand /></Link>
          </div>
          <div className="flex items-center gap-3">
            {bell("mobile")}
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
        <main className="app-content"><div className="app-topbar">{bell("desktop")}</div>{children}</main>
      </div>
    </ThemeProvider>
  );
}
