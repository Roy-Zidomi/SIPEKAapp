import { z } from "zod";

export const createUserSchema = z.object({
  display_name: z.string().trim().min(2).max(120),
  email: z.email().max(254).transform((value) => value.trim().toLowerCase()),
  role: z.enum(["REPORTER", "COORDINATOR", "TECHNICIAN", "ADMIN"]),
});

export const updateUserSchema = z.object({
  display_name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(["REPORTER", "COORDINATOR", "TECHNICIAN", "ADMIN"]).optional(),
  is_active: z.boolean().optional(),
  reason: z.string().trim().min(3).max(1000),
}).refine((value) => value.display_name !== undefined || value.role !== undefined || value.is_active !== undefined, {
  message: "Tidak ada perubahan yang dikirim.",
});

export const resetCredentialsSchema = z.object({ reason: z.string().trim().min(3).max(1000) });
