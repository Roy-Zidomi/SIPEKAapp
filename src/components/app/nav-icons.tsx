"use client";

import {
  Bell, CalendarCheck, ClipboardText, ClockCounterClockwise, DoorOpen, DownloadSimple, GearSix,
  Lifebuoy, Megaphone, Package, PlusCircle, SquaresFour, UsersThree, type Icon,
} from "@phosphor-icons/react";

/** One icon per menu entry. The layout is a server component, so it names icons by key. */
export const navIcons = {
  dashboard: SquaresFour,
  tickets: ClipboardText,
  newTicket: PlusCircle,
  helpdesk: Lifebuoy,
  readiness: DoorOpen,
  announcements: Megaphone,
  bookings: CalendarCheck,
  loans: Package,
  notifications: Bell,
  accounts: UsersThree,
  services: GearSix,
  activity: ClockCounterClockwise,
  exports: DownloadSimple,
} satisfies Record<string, Icon>;

export type NavIconName = keyof typeof navIcons;
