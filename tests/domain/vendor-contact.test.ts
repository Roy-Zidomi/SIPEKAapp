import { describe, expect, it } from "vitest";

import { telHref, whatsappNumber } from "@/lib/format/phone";

describe("vendor contact links", () => {
  it("turns Indonesian mobile numbers into wa.me numbers in any common notation", () => {
    expect(whatsappNumber("0812-3456-7890")).toBe("6281234567890");
    expect(whatsappNumber("+62 812 3456 7890")).toBe("6281234567890");
    expect(whatsappNumber("6281234567890")).toBe("6281234567890");
    expect(whatsappNumber("(0857) 1234 5678")).toBe("6285712345678");
  });

  it("gives no WhatsApp link for landlines, toll-free, foreign, or malformed numbers", () => {
    expect(whatsappNumber("021-5551234")).toBeNull();
    expect(whatsappNumber("0800-0000-0001")).toBeNull();
    expect(whatsappNumber("+1 415 555 0100")).toBeNull();
    expect(whatsappNumber("0812 ext 12")).toBeNull();
    expect(whatsappNumber("08")).toBeNull();
  });

  it("keeps a dialable tel: link, including landlines", () => {
    expect(telHref("021-555 1234")).toBe("tel:0215551234");
    expect(telHref("+62 812-3456-7890")).toBe("tel:+6281234567890");
    expect(telHref("—")).toBeNull();
  });
});
