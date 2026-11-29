import { describe, expect, it } from "vitest";

import {
  reporterRegistrationSchema,
  selfServiceRegistrationSource,
  strongPasswordSchema,
} from "@/modules/auth/registration";

describe("reporter registration validation", () => {
  it("normalizes a valid public reporter registration", () => {
    const result = reporterRegistrationSchema.parse({
      display_name: "  Dosen   Pelapor  ",
      email: "DOSEN.PELAPOR@EXAMPLE.COM",
      password: "KataSandi-Aman1!",
      password_confirmation: "KataSandi-Aman1!",
    });

    expect(result.display_name).toBe("Dosen Pelapor");
    expect(result.email).toBe("dosen.pelapor@example.com");
    expect(selfServiceRegistrationSource).toBe("SELF_SERVICE_REPORTER");
  });

  it("rejects weak passwords and mismatched confirmation", () => {
    const result = reporterRegistrationSchema.safeParse({
      display_name: "Pelapor",
      email: "pelapor@example.com",
      password: "terlalulemah",
      password_confirmation: "berbeda",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.password?.length).toBeGreaterThan(0);
      expect(result.error.flatten().fieldErrors.password_confirmation).toContain("Konfirmasi kata sandi tidak cocok.");
    }
  });

  it("uses the same strong-password policy for registration and password changes", () => {
    expect(strongPasswordSchema.safeParse("KataSandi-Aman1!").success).toBe(true);
    expect(strongPasswordSchema.safeParse("passwordpanjang").success).toBe(false);
  });
});
