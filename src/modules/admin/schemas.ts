import { z } from "zod";

export const createUserSchema = z.object({
  display_name: z.string().trim().min(2).max(120),
  email: z.email().max(254).transform((value) => value.trim().toLowerCase()),
  role: z.enum(["REPORTER", "COORDINATOR", "TECHNICIAN", "ADMIN"]),
  building_ids: z.array(z.uuid()).max(20).default([]),
  ticket_category_ids: z.array(z.uuid()).max(20).default([]),
}).superRefine((value, context) => {
  if (value.role !== "TECHNICIAN") return;
  if (!value.building_ids.length) {
    context.addIssue({ code: "custom", path: ["building_ids"], message: "Pilih minimal satu gedung teknisi." });
  }
  if (!value.ticket_category_ids.length) {
    context.addIssue({ code: "custom", path: ["ticket_category_ids"], message: "Pilih minimal satu bidang teknisi." });
  }
  if (new Set(value.building_ids).size !== value.building_ids.length) {
    context.addIssue({ code: "custom", path: ["building_ids"], message: "Gedung tidak boleh duplikat." });
  }
  if (new Set(value.ticket_category_ids).size !== value.ticket_category_ids.length) {
    context.addIssue({ code: "custom", path: ["ticket_category_ids"], message: "Bidang tidak boleh duplikat." });
  }
});

export const updateUserSchema = z.object({
  display_name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(["REPORTER", "COORDINATOR", "TECHNICIAN", "ADMIN"]).optional(),
  is_active: z.boolean().optional(),
  reason: z.string().trim().min(3).max(1000),
}).refine((value) => value.display_name !== undefined || value.role !== undefined || value.is_active !== undefined, {
  message: "Tidak ada perubahan yang dikirim.",
});

/** A user id from the URL, in the canonical lowercase form the database returns. */
export const userIdSchema = z.uuid().transform((value) => value.toLowerCase());

export const resetCredentialsSchema = z.object({ reason: z.string().trim().min(3).max(1000) });

/** Takes a catalog item (bookable resource, equipment type) in or out of service. */
export const catalogActivationSchema = z.object({
  is_active: z.boolean(),
  reason: z.string().trim().min(3).max(1000),
});
