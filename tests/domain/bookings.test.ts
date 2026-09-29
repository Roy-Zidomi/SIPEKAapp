import { describe, expect, it } from "vitest";

import { createBookableResourceSchema, createBookingSchema } from "@/modules/bookings/schemas";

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
