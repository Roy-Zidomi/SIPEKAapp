import { describe, expect, it } from "vitest";

import { createHelpdeskTicketSchema } from "@/modules/helpdesk/schemas";

describe("helpdesk contracts", () => {
  const valid = {
    category_id: crypto.randomUUID(),
    room_id: null,
    title: "Tidak dapat masuk ke LMS",
    description: "Halaman masuk selalu menampilkan pesan akun tidak ditemukan.",
    urgent_flag: false,
    attachment_ids: [],
  };

  it("menerima permintaan layanan jarak jauh tanpa lokasi", () => {
    expect(createHelpdeskTicketSchema.safeParse(valid).success).toBe(true);
  });

  it("menerima lokasi untuk masalah jaringan atau perangkat", () => {
    expect(createHelpdeskTicketSchema.safeParse({ ...valid, room_id: crypto.randomUUID() }).success).toBe(true);
  });

  it("menolak deskripsi terlalu pendek dan terlalu banyak lampiran", () => {
    expect(createHelpdeskTicketSchema.safeParse({ ...valid, description: "error" }).success).toBe(false);
    expect(createHelpdeskTicketSchema.safeParse({ ...valid, attachment_ids: Array.from({ length: 4 }, () => crypto.randomUUID()) }).success).toBe(false);
  });
});
