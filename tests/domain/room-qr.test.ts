import { describe, expect, it } from "vitest";

import { qrSvgPath, roomQrUrl } from "@/modules/rooms/qr";

const roomId = "20000000-0000-4000-8000-000000000004";

describe("QR ruang (PRD CLS-F04)", () => {
  it("hanya membawa alamat ruang di bawah origin aplikasi", () => {
    expect(roomQrUrl("https://sipeka.example", roomId)).toBe(`https://sipeka.example/q/${roomId}`);
    expect(roomQrUrl("https://sipeka.example/", roomId)).toBe(`https://sipeka.example/q/${roomId}`);
  });

  it("menggambar kode QR yang sah dengan zona sunyi empat modul", () => {
    const value = roomQrUrl("https://sipeka.example", roomId);
    const { size, path } = qrSvgPath(value);
    const modules = size - 8;
    const dark = (col: number, row: number) => new RegExp(`(?:^|z)M${col + 4} ${row + 4}h1v1h-1z`).test(path);

    // QR symbols are 17 + 4 × version modules wide.
    expect(modules).toBeGreaterThanOrEqual(21);
    expect((modules - 17) % 4).toBe(0);
    // Finder patterns put a dark module in three corners, with a light separator beside them.
    expect(dark(0, 0)).toBe(true);
    expect(dark(modules - 1, 0)).toBe(true);
    expect(dark(0, modules - 1)).toBe(true);
    expect(dark(7, 0)).toBe(false);
    // Nothing is drawn in the quiet zone.
    expect(path).not.toMatch(/M[0-3] /);
    expect(qrSvgPath(value)).toEqual({ size, path });
  });
});
