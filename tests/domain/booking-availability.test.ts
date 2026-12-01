import { describe, expect, it } from "vitest";

import { describeUnavailable, formatDuration } from "@/modules/bookings/availability";

const room = { min_duration_minutes: 30, max_duration_minutes: 240 };

describe("booking availability reasons", () => {
  it("formats durations in hours and minutes", () => {
    expect(formatDuration(30)).toBe("30 menit");
    expect(formatDuration(240)).toBe("4 jam");
    expect(formatDuration(90)).toBe("1 jam 30 menit");
  });

  it("names the room's limit when the requested time is too long or too short", () => {
    expect(describeUnavailable({ ...room, unavailable_reason: "DURATION" }, 300)).toBe("Durasi 5 jam melebihi batas ruang ini, maksimal 4 jam.");
    expect(describeUnavailable({ ...room, unavailable_reason: "DURATION" }, 15)).toBe("Durasi 15 menit kurang dari batas ruang ini, minimal 30 menit.");
  });

  it("explains closed days, opening hours, closures and bookings", () => {
    expect(describeUnavailable({ ...room, unavailable_reason: "CLOSED_DAY", day_of_week: 0 }, 60)).toBe("Ruang ini tutup pada hari Minggu.");
    expect(describeUnavailable({ ...room, unavailable_reason: "OUTSIDE_HOURS", day_opens_at: "07:00", day_closes_at: "21:00" }, 120))
      .toBe("Di luar jam operasional hari itu, 07.00–21.00 WIB.");
    expect(describeUnavailable({ ...room, unavailable_reason: "MULTI_DAY" }, 120)).toBe("Booking harus mulai dan selesai pada hari yang sama.");
    expect(describeUnavailable({ ...room, unavailable_reason: "BLACKOUT" }, 60)).toMatch(/ditutup sementara/);
    expect(describeUnavailable({ ...room, unavailable_reason: "BOOKED" }, 60)).toMatch(/Sudah dibooking/);
  });

  it("says nothing when the room is available or no time was checked", () => {
    expect(describeUnavailable({ ...room, unavailable_reason: null }, 60)).toBeNull();
    expect(describeUnavailable(room, 60)).toBeNull();
  });
});
