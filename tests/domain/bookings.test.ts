import { describe, expect, it } from "vitest";

import {
  bookableResourcePolicySchema, createBookableResourceSchema, createBookingSchema, createResourceBlackoutSchema,
} from "@/modules/bookings/schemas";

const policy = {
  expected_revision: "2026-10-29 08:00:00.123456+00",
  name: "Ruang Kolaborasi",
  resource_type: "ROOM",
  description: "",
  capacity: 30,
  min_duration_minutes: 30,
  max_duration_minutes: 240,
  lead_time_minutes: 60,
  cancellation_cutoff_minutes: 120,
  check_in_before_minutes: 30,
  check_in_after_minutes: 15,
  feature_ids: [],
  hours: [{ day_of_week: 1, opens_at: "07:00", closes_at: "21:00" }],
  reason: "Penataan ulang kursi",
};

const blackout = {
  starts_at: "2026-11-02T07:00:00+07:00",
  ends_at: "2026-11-02T17:00:00+07:00",
  reason: "Dipakai ujian akhir semester",
};

describe("aturan dan penutupan ruang booking", () => {
  it("menerima aturan valid, mengosongkan deskripsi kosong, dan menolak durasi terbalik", () => {
    const parsed = bookableResourcePolicySchema.safeParse(policy);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.description).toBeNull();
    expect(bookableResourcePolicySchema.safeParse({ ...policy, min_duration_minutes: 300 }).success).toBe(false);
  });

  it("menolak jam tutup sebelum jam buka, hari ganda, ruang tanpa hari buka, dan jam di luar format", () => {
    const issues = (hours: unknown) => bookableResourcePolicySchema.safeParse({ ...policy, hours }).error?.issues ?? [];
    expect(issues([{ day_of_week: 1, opens_at: "21:00", closes_at: "07:00" }])[0]?.path).toEqual(["hours", 0, "closes_at"]);
    expect(issues([{ day_of_week: 1, opens_at: "07:00", closes_at: "12:00" }, { day_of_week: 1, opens_at: "13:00", closes_at: "17:00" }])).not.toHaveLength(0);
    expect(issues([])).not.toHaveLength(0);
    expect(issues([{ day_of_week: 1, opens_at: "7:00", closes_at: "24:00" }])).not.toHaveLength(0);
    expect(issues([{ day_of_week: 7, opens_at: "07:00", closes_at: "12:00" }])).not.toHaveLength(0);
  });

  it("menolak fitur ganda", () => {
    const id = crypto.randomUUID();
    expect(bookableResourcePolicySchema.safeParse({ ...policy, feature_ids: [id, id] }).success).toBe(false);
  });

  it("penutupan harus berakhir setelah mulai, paling lama 366 hari, dan tidak membatalkan booking tanpa diminta", () => {
    const parsed = createResourceBlackoutSchema.parse(blackout);
    expect(parsed.resolve_conflicts).toBe(false);
    expect(createResourceBlackoutSchema.safeParse({ ...blackout, ends_at: blackout.starts_at }).success).toBe(false);
    expect(createResourceBlackoutSchema.safeParse({ ...blackout, ends_at: "2027-11-04T07:00:00+07:00" }).success).toBe(false);
  });

  it("membatasi alasan penutupan agar muat di pemberitahuan pembatalan", () => {
    expect(createResourceBlackoutSchema.safeParse({ ...blackout, reason: "x".repeat(501) }).success).toBe(false);
    expect(createResourceBlackoutSchema.safeParse({ ...blackout, reason: "ok" }).success).toBe(false);
  });
});

describe("booking contracts", () => {
  it("menerima interval valid dan menolak waktu selesai sebelum mulai", () => {
    const base = {
      resource_id: crypto.randomUUID(),
      purpose: "Diskusi tugas kelompok",
      participant_count: 8,
      starts_at: "2026-10-02T09:00:00+07:00",
      ends_at: "2026-10-02T11:00:00+07:00",
    };
    expect(createBookingSchema.safeParse(base).success).toBe(true);
    expect(createBookingSchema.safeParse({ ...base, ends_at: "2026-10-02T08:00:00+07:00" }).success).toBe(false);
  });

  it("menolak resource dengan durasi maksimum lebih kecil dari minimum", () => {
    expect(createBookableResourceSchema.safeParse({
      room_id: crypto.randomUUID(),
      code: "LAB-DEMO",
      name: "Lab Demo",
      resource_type: "LAB",
      capacity: 20,
      min_duration_minutes: 120,
      max_duration_minutes: 60,
    }).success).toBe(false);
  });
});
