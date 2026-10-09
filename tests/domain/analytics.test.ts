import { describe, expect, it } from "vitest";

import { formatDurationHours, formatPercent, periodFromParam } from "@/modules/analytics/domain";

describe("analytics formatting", () => {
  it("menerima periode yang tersedia dan kembali ke 30 hari untuk nilai lain", () => {
    expect(periodFromParam("7")).toBe(7);
    expect(periodFromParam("90")).toBe(90);
    expect(periodFromParam("365")).toBe(30);
    expect(periodFromParam("abc")).toBe(30);
    expect(periodFromParam(undefined)).toBe(30);
  });

  it("menampilkan durasi dalam menit, jam, atau hari", () => {
    expect(formatDurationHours(null)).toBe("-");
    expect(formatDurationHours(0.25)).toBe("15 menit");
    expect(formatDurationHours(0)).toBe("1 menit");
    expect(formatDurationHours(5.6)).toBe("6 jam");
    expect(formatDurationHours(47.4)).toBe("47 jam");
    expect(formatDurationHours(60)).toBe("2,5 hari");
  });

  it("menampilkan persentase bulat atau tanda kosong", () => {
    expect(formatPercent(null)).toBe("-");
    expect(formatPercent(0.666)).toBe("67%");
    expect(formatPercent(1)).toBe("100%");
  });
});
