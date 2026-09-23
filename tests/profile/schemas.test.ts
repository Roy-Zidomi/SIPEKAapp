import { describe, expect, it } from "vitest";

import {
  avatarCompleteSchema,
  avatarUploadIntentSchema,
  profileNameSchema,
} from "@/modules/profile/schemas";

describe("profile input schemas", () => {
  it("merapikan spasi nama dan mempertahankan nama yang valid", () => {
    expect(profileNameSchema.parse({ display_name: "  Eren   Yeager  " })).toEqual({
      display_name: "Eren Yeager",
    });
  });

  it("menolak nama yang terlalu pendek", () => {
    expect(() => profileNameSchema.parse({ display_name: " A " })).toThrow();
  });

  it("membatasi tipe dan ukuran foto profil", () => {
    expect(avatarUploadIntentSchema.parse({
      mime_type: "image/webp",
      size_bytes: 1_000_000,
    })).toEqual({ mime_type: "image/webp", size_bytes: 1_000_000 });

    expect(() => avatarUploadIntentSchema.parse({
      mime_type: "image/svg+xml",
      size_bytes: 500,
    })).toThrow();
    expect(() => avatarUploadIntentSchema.parse({
      mime_type: "image/png",
      size_bytes: 1_000_001,
    })).toThrow();
  });

  it("memerlukan path dan MIME saat menyelesaikan upload", () => {
    expect(avatarCompleteSchema.safeParse({ path: "short.png", mime_type: "image/png" }).success).toBe(false);
  });
});
