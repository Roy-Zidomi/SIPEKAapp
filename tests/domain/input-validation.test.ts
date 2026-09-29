import { describe, expect, it } from "vitest";

import { uploadIntentSchema } from "@/modules/attachments/schemas";
import { createUserSchema } from "@/modules/admin/schemas";
import { assignmentSchema, createTicketSchema, resolutionSchema, workLogSchema } from "@/modules/tickets/schemas";

describe("input contracts", () => {
  it("menerima laporan teks tanpa fasilitas dan foto", () => {
    const parsed = createTicketSchema.parse({
      room_id: "20000000-0000-4000-8000-000000000001",
      title: "Lampu tidak menyala",
      description: "Lampu di sisi timur tidak menyala sejak pagi.",
    });
    expect(parsed.attachment_ids).toEqual([]);
    expect(parsed.urgent_flag).toBe(false);
  });

  it("menolak lebih dari tiga lampiran per aksi", () => {
    expect(() => createTicketSchema.parse({
      room_id: "20000000-0000-4000-8000-000000000001",
      title: "Lampu tidak menyala",
      description: "Lampu di sisi timur tidak menyala sejak pagi.",
      attachment_ids: [
        "10000000-0000-4000-8000-000000000001", "10000000-0000-4000-8000-000000000002",
        "10000000-0000-4000-8000-000000000003", "10000000-0000-4000-8000-000000000004",
      ],
    })).toThrow();
  });

  it("menolak SVG, HTML, dan file di atas dua juta byte", () => {
    expect(uploadIntentSchema.safeParse({ purpose: "REPORT", mime_type: "image/svg+xml", size_bytes: 100 }).success).toBe(false);
    expect(uploadIntentSchema.safeParse({ purpose: "REPORT", mime_type: "image/png", size_bytes: 2_000_001 }).success).toBe(false);
  });

  it("menegakkan bentuk assignment internal dan eksternal", () => {
    expect(assignmentSchema.safeParse({ handler_type: "INTERNAL", internal_technician_id: crypto.randomUUID(), expected_version: 1 }).success).toBe(true);
    expect(assignmentSchema.safeParse({ handler_type: "EXTERNAL", internal_technician_id: crypto.randomUUID(), expected_version: 1 }).success).toBe(false);
  });

  it("mewajibkan alasan bila resolusi tidak memiliki foto", () => {
    const base = { action_summary: "Mengganti komponen", test_result: "Berfungsi normal", occurred_at: new Date().toISOString(), expected_version: 2, attachment_ids: [] };
    expect(resolutionSchema.safeParse(base).success).toBe(false);
    expect(resolutionSchema.safeParse({ ...base, no_photo_reason: "Area tidak mengizinkan dokumentasi" }).success).toBe(true);
  });

  it("menolak waktu kerja jauh di masa depan", () => {
    expect(workLogSchema.safeParse({ event_type: "PROGRESS", visibility: "PUBLIC", description: "Pemeriksaan berjalan", occurred_at: new Date(Date.now() + 60 * 60_000).toISOString() }).success).toBe(false);
  });

  it("mewajibkan gedung dan bidang saat membuat akun teknisi", () => {
    const base = { display_name: "Teknisi TULT", email: "teknisi@example.test", role: "TECHNICIAN" };
    expect(createUserSchema.safeParse(base).success).toBe(false);
    expect(createUserSchema.safeParse({
      ...base,
      building_ids: ["10000000-0000-4000-8000-000000000003"],
      ticket_category_ids: ["40000000-0000-4000-8000-000000000002"],
    }).success).toBe(true);
  });
});
