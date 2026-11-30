"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { Buildings, List, X } from "@phosphor-icons/react";

import { navIcons, type NavIconName } from "@/components/app/nav-icons";

export type NavItem = { href: string; label: string; icon: NavIconName; count?: number };

// The longest matching href wins, so /app/tickets/new marks "Buat laporan"
// instead of "Laporan", and /app only matches the dashboard itself.
function activeHref(items: NavItem[], pathname: string) {
  return items
    .filter((item) => pathname === item.href || (item.href !== "/app" && pathname.startsWith(`${item.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const current = activeHref(items, pathname);
  return items.map((item) => {
    const Icon = navIcons[item.icon];
    return <Link aria-current={item.href === current ? "page" : undefined} className="nav-link" href={item.href} key={item.href} title={item.label}>
      <Icon aria-hidden="true" className="nav-icon" size={18} />
      <span className="nav-label">{item.label}</span>
      {item.count ? <span className="nav-count"><span className="sr-only">, belum dibaca: </span>{item.count}</span> : null}
    </Link>;
  });
}

/** The product name with its mark, as on the landing page. */
export function Brand() {
  return <>
    <span aria-hidden="true" className="brand-mark"><Buildings size={16} weight="bold" /></span>
    <span className="brand-text">SIPEKA <span>Campus</span></span>
  </>;
}

export function MobileNav({ items, footer, search }: { items: NavItem[]; footer: ReactNode; search?: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();

  // Covers navigation that does not start from a click inside the drawer, such as the back button.
  useEffect(() => {
    dialogRef.current?.close();
  }, [pathname]);

  return (
    <>
      <button
        aria-controls="mobile-navigation"
        aria-haspopup="dialog"
        aria-label="Buka menu navigasi"
        className="icon-button"
        onClick={() => dialogRef.current?.showModal()}
        type="button"
      >
        <List size={22} aria-hidden="true" />
      </button>
      <dialog
        aria-label="Menu navigasi"
        className="mobile-drawer"
        id="mobile-navigation"
        onClick={(event) => {
          // A click on the dialog element itself lands on the backdrop; links close the drawer as they navigate.
          if (event.target === event.currentTarget || (event.target as Element).closest("a")) event.currentTarget.close();
        }}
        ref={dialogRef}
      >
        <div className="mobile-drawer-panel">
          <div className="flex items-center justify-between">
            <span className="brand"><Brand /></span>
            <button aria-label="Tutup menu navigasi" className="icon-button" onClick={() => dialogRef.current?.close()} type="button">
              <X size={22} aria-hidden="true" />
            </button>
          </div>
          {search}
          <nav aria-label="Navigasi utama" className="grid gap-1">
            <NavLinks items={items} />
          </nav>
          <div className="sidebar-bottom mt-auto">{footer}</div>
        </div>
      </dialog>
    </>
  );
}
