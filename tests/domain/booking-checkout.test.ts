import { describe, expect, it } from "vitest";

import { checkOutBookingSchema } from "@/modules/bookings/schemas";

describe("booking checkout form", () => {
  const confirmed = { expected_version: 3, room_tidy: true, devices_off: true, nothing_left: true };

  it("needs all three confirmations; notes are optional and blank notes become null", () => {
    expect(checkOutBookingSchema.parse({ ...confirmed, notes: "  " }).notes).toBeNull();
    expect(checkOutBookingSchema.parse({ ...confirmed, notes: "AC agak bising" }).notes).toBe("AC agak bising");
    for (const field of ["room_tidy", "devices_off", "nothing_left"] as const) {
      expect(checkOutBookingSchema.safeParse({ ...confirmed, [field]: false }).success).toBe(false);
    }
  });

  it("keeps notes short enough for the history", () => {
    expect(checkOutBookingSchema.safeParse({ ...confirmed, notes: "x".repeat(1001) }).success).toBe(false);
  });
});
