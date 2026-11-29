import { describe, expect, it } from "vitest";

import { announcementApplies, announcementPhase, announcementScope } from "@/modules/announcements/model";
import { announcementInputSchema, endAnnouncementSchema } from "@/modules/announcements/service";

const gku = "10000000-0000-4000-8000-000000000004";
const tult = "10000000-0000-4000-8000-000000000003";
const facility = "d0000000-0000-4000-8000-000000000001";
const itSupport = "d0000000-0000-4000-8000-000000000002";

describe("fase pengumuman", () => {
  const window = { starts_at: "2026-12-01T09:00:00+07:00", ends_at: "2026-12-01T15:00:00+07:00", ended_at: null };

  it("akan datang sebelum mulai, berlaku selama jendela, lalu selesai", () => {
    expect(announcementPhase(window, new Date("2026-12-01T08:59:00+07:00"))).toBe("UPCOMING");
    expect(announcementPhase(window, new Date("2026-12-01T09:00:00+07:00"))).toBe("ACTIVE");
    expect(announcementPhase(window, new Date("2026-12-01T14:59:00+07:00"))).toBe("ACTIVE");
    expect(announcementPhase(window, new Date("2026-12-01T15:00:00+07:00"))).toBe("OVER");
  });

  it("selesai begitu diakhiri, walau waktunya belum habis", () => {
    expect(announcementPhase({ ...window, ended_at: "2026-12-01T10:00:00+07:00" }, new Date("2026-12-01T10:30:00+07:00"))).toBe("OVER");
  });
});

describe("cakupan pengumuman", () => {
  const wifiGku = { building_id: gku, service_domain_id: itSupport };
  const campusLms = { building_id: null, service_domain_id: "d0000000-0000-4000-8000-000000000003" };
  const campusAll = { building_id: null, service_domain_id: null };

  it("pengumuman gedung hanya untuk gedung itu, apa pun layanannya", () => {
    expect(announcementApplies(wifiGku, { buildingId: gku, serviceDomainId: facility })).toBe(true);
    expect(announcementApplies(wifiGku, { buildingId: tult, serviceDomainId: itSupport })).toBe(false);
    expect(announcementApplies(wifiGku, { buildingId: null, serviceDomainId: itSupport })).toBe(false);
  });

  it("pengumuman seluruh kampus berlaku di mana saja, dibatasi layanannya bila disebut", () => {
    expect(announcementApplies(campusAll, { buildingId: tult, serviceDomainId: facility })).toBe(true);
    expect(announcementApplies(campusLms, { buildingId: tult, serviceDomainId: facility })).toBe(false);
    expect(announcementApplies(campusLms, { buildingId: null, serviceDomainId: null })).toBe(true);
    expect(announcementApplies(campusLms, { buildingId: null, serviceDomainId: "d0000000-0000-4000-8000-000000000003" })).toBe(true);
  });

  it("menuliskan cakupan untuk pembaca", () => {
    expect(announcementScope({ building_id: gku, building_name: "GKU", service_domain_name: "Teknologi Informasi" })).toBe("GKU · Teknologi Informasi");
    expect(announcementScope({ building_id: null, building_name: null, service_domain_name: null })).toBe("Seluruh kampus");
    expect(announcementScope({ building_id: gku, building_name: null, service_domain_name: null })).toBe("Gedung nonaktif");
  });
});

describe("isian pengumuman", () => {
  const input = {
    kind: "DISRUPTION",
    title: "  Wi-Fi GKU sedang gangguan  ",
    building_id: gku,
    service_domain_id: "",
    starts_at: "2026-12-01T09:00:00+07:00",
    ends_at: "2026-12-01T13:00:00+07:00",
  };

  it("merapikan judul, mengosongkan keterangan, dan membaca pilihan kosong sebagai seluruh kampus atau semua layanan", () => {
    expect(announcementInputSchema.parse(input)).toEqual({ ...input, title: "Wi-Fi GKU sedang gangguan", body: "", service_domain_id: null, ticket_number: null });
  });

  it("membaca nomor laporan terkait dalam huruf besar, dan isian kosong sebagai tanpa laporan", () => {
    expect(announcementInputSchema.parse({ ...input, ticket_number: "  sipeka-2026-000123 " }).ticket_number).toBe("SIPEKA-2026-000123");
    expect(announcementInputSchema.parse({ ...input, ticket_number: "" }).ticket_number).toBeNull();
    expect(announcementInputSchema.parse(input).ticket_number).toBeNull();
    expect(announcementInputSchema.safeParse({ ...input, ticket_number: "X".repeat(41) }).success).toBe(false);
  });

  it("menolak jenis yang tidak dikenal, judul terlalu pendek, dan waktu tanpa zona", () => {
    expect(announcementInputSchema.safeParse({ ...input, kind: "URGENT" }).success).toBe(false);
    expect(announcementInputSchema.safeParse({ ...input, title: "Wifi" }).success).toBe(false);
    expect(announcementInputSchema.safeParse({ ...input, starts_at: "2026-12-01T09:00" }).success).toBe(false);
    expect(announcementInputSchema.safeParse({ ...input, building_id: "GKU" }).success).toBe(false);
  });

  it("catatan penutupan boleh kosong, tetapi bila diisi minimal 3 huruf", () => {
    expect(endAnnouncementSchema.parse({ expected_version: 2, note: "  " })).toEqual({ expected_version: 2, note: null });
    expect(endAnnouncementSchema.parse({ expected_version: 2 })).toEqual({ expected_version: 2, note: null });
    expect(endAnnouncementSchema.safeParse({ expected_version: 2, note: "ok" }).success).toBe(false);
    expect(endAnnouncementSchema.safeParse({ expected_version: 0 }).success).toBe(false);
  });
});
