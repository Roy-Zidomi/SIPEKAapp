// Shared by the server and the browser: the kinds of service announcement, the
// phase of one at a given moment, and which announcements concern a place or a
// service, so a form can show the known problems before someone reports them.

export const announcementKinds = ["DISRUPTION", "MAINTENANCE", "INFO"] as const;
export type AnnouncementKind = (typeof announcementKinds)[number];

export const announcementKindLabels: Record<AnnouncementKind, string> = {
  DISRUPTION: "Gangguan",
  MAINTENANCE: "Pemeliharaan terjadwal",
  INFO: "Informasi",
};

/** The report an announcement links, as far as the reader may know it. */
export type AnnouncementTicket = {
  id: string;
  ticket_number: string;
  status: string;
  is_mine: boolean;
  is_following: boolean;
  can_follow: boolean;
};

export type Announcement = {
  id: string;
  kind: AnnouncementKind;
  title: string;
  body: string;
  building_id: string | null;
  building_name: string | null;
  service_domain_id: string | null;
  service_domain_name: string | null;
  starts_at: string;
  ends_at: string;
  ended_at: string | null;
  end_note: string | null;
  ticket: AnnouncementTicket | null;
  version: number;
  updated_at: string;
};

export type AnnouncementPhase = "UPCOMING" | "ACTIVE" | "OVER";

export function announcementPhase(item: Pick<Announcement, "starts_at" | "ends_at" | "ended_at">, now = new Date()): AnnouncementPhase {
  if (item.ended_at || new Date(item.ends_at).getTime() <= now.getTime()) return "OVER";
  return new Date(item.starts_at).getTime() > now.getTime() ? "UPCOMING" : "ACTIVE";
}

/**
 * A building announcement concerns that building whatever the service. A
 * campus-wide one concerns every place, but only its own service domain when it
 * names one and the place's domain is known, so the facility form leaves out a
 * campus-wide LMS outage while a building's Wi-Fi outage still shows there.
 */
export function announcementApplies(
  item: Pick<Announcement, "building_id" | "service_domain_id">,
  context: { buildingId?: string | null; serviceDomainId?: string | null },
) {
  if (item.building_id) return item.building_id === context.buildingId;
  return !item.service_domain_id || !context.serviceDomainId || item.service_domain_id === context.serviceDomainId;
}

/** "GKU · Teknologi Informasi", "Seluruh kampus", … */
export function announcementScope(item: Pick<Announcement, "building_id" | "building_name" | "service_domain_name">) {
  const place = item.building_id ? item.building_name ?? "Gedung nonaktif" : "Seluruh kampus";
  return item.service_domain_name ? `${place} · ${item.service_domain_name}` : place;
}
