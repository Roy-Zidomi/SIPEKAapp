"use client";

import { SidebarSimple } from "@phosphor-icons/react";

import { useTheme } from "@/components/theme/theme-provider";

/** Narrows the desktop sidebar to its icons, or widens it back to show the labels. */
export function SidebarToggle() {
  const { sidebar, setSidebar } = useTheme();
  const collapsed = sidebar === "collapsed";
  const label = collapsed ? "Lebarkan sidebar" : "Ciutkan sidebar";
  return <button
    aria-expanded={!collapsed}
    aria-label={label}
    className="sidebar-toggle"
    onClick={() => setSidebar(collapsed ? "expanded" : "collapsed")}
    title={label}
    type="button"
  >
    <SidebarSimple aria-hidden="true" size={18} />
  </button>;
}
