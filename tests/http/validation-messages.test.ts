import { describe, expect, it } from "vitest";
import { z } from "zod";

import "@/lib/validation/messages";
import { normalizeError } from "@/lib/http/api-error";

function fieldErrors(schema: z.ZodType, value: unknown) {
  const result = schema.safeParse(value);
  if (result.success) throw new Error("expected a validation error");
  return normalizeError(result.error).fieldErrors;
}

describe("validation messages", () => {
  it("menjelaskan kesalahan isian dalam bahasa Indonesia yang singkat", () => {
    const schema = z.object({
      purpose: z.string().trim().min(5).max(500),
      name: z.string().trim().min(1),
      participant_count: z.number().int().min(1).max(1000),
      email: z.email(),
      starts_at: z.iso.datetime({ offset: true }),
      resource_id: z.uuid(),
      role: z.enum(["REPORTER", "ADMIN"]),
      items: z.array(z.string()).min(1),
    });
    expect(fieldErrors(schema, {
      purpose: "ab", name: "", participant_count: 2000, email: "bukan-email", starts_at: "besok", resource_id: "x", role: "ROOT", items: [],
    })).toEqual({
      purpose: ["Minimal 5 karakter."],
      name: ["Wajib diisi."],
      participant_count: ["Maksimal 1000."],
      email: ["Alamat email tidak valid."],
      starts_at: ["Tanggal dan waktu tidak valid."],
      resource_id: ["Pilihan tidak valid."],
      role: ["Pilihan tidak valid."],
      items: ["Pilih minimal 1."],
    });
  });

  it("memakai pesan skema bila skema menyediakannya", () => {
    const schema = z.object({ reason: z.string().min(3, "Alasan minimal 3 karakter.") });
    expect(fieldErrors(schema, { reason: "x" })).toEqual({ reason: ["Alasan minimal 3 karakter."] });
    expect(fieldErrors(z.object({ reason: z.string() }), {})).toEqual({ reason: ["Wajib diisi."] });
  });
});
