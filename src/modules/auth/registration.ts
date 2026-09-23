import { z } from "zod";

export const selfServiceRegistrationSource = "SELF_SERVICE_REPORTER";

const emailSchema = z
  .email("Format email tidak valid.")
  .max(254, "Email terlalu panjang.")
  .transform((value) => value.trim().toLowerCase());

export const strongPasswordSchema = z
  .string()
  .min(12, "Kata sandi minimal 12 karakter.")
  .max(200, "Kata sandi terlalu panjang.")
  .regex(/[a-z]/, "Kata sandi harus memiliki huruf kecil.")
  .regex(/[A-Z]/, "Kata sandi harus memiliki huruf besar.")
  .regex(/[0-9]/, "Kata sandi harus memiliki angka.")
  .regex(/[^A-Za-z0-9]/, "Kata sandi harus memiliki simbol.");

export const reporterRegistrationSchema = z
  .object({
    display_name: z
      .string()
      .trim()
      .min(2, "Nama minimal 2 karakter.")
      .max(120, "Nama maksimal 120 karakter.")
      .transform((value) => value.replace(/\s+/g, " ")),
    email: emailSchema,
    password: strongPasswordSchema,
    password_confirmation: z.string().max(200),
  })
  .refine((value) => value.password === value.password_confirmation, {
    message: "Konfirmasi kata sandi tidak cocok.",
    path: ["password_confirmation"],
  });

export const passwordRecoveryEmailSchema = z.object({ email: emailSchema });

export const passwordRecoveryOtpSchema = passwordRecoveryEmailSchema.extend({
  token: z.string().trim().regex(/^\d{6}$/, "OTP harus terdiri dari 6 angka."),
});
