import { z } from "zod";

export const profileNameSchema = z.object({
  display_name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(120, "Nama maksimal 120 karakter.")
    .transform((value) => value.replace(/\s+/g, " ")),
});

export const avatarMimeSchema = z.enum(["image/jpeg", "image/png", "image/webp"]);

export const avatarUploadIntentSchema = z.object({
  mime_type: avatarMimeSchema,
  size_bytes: z.number().int().min(1).max(1_000_000, "Ukuran foto profil maksimal 1 MB."),
});

export const avatarCompleteSchema = z.object({
  path: z.string().trim().min(40).max(500),
  mime_type: avatarMimeSchema,
});
