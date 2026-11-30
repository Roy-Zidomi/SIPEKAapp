import { describe, expect, it } from "vitest";

import { parseTextSize, stepTextSize, textSizePercent } from "@/lib/text-size";

describe("ukuran teks", () => {
  it("reads only known sizes from the cookie and falls back to the default", () => {
    expect(parseTextSize("lg")).toBe("lg");
    expect(parseTextSize("huge")).toBe("md");
    expect(parseTextSize(undefined)).toBe("md");
  });

  it("steps one size at a time and stops at both ends", () => {
    expect(stepTextSize("md", 1)).toBe("lg");
    expect(stepTextSize("lg", 1)).toBe("xl");
    expect(stepTextSize("xl", 1)).toBe("xl");
    expect(stepTextSize("md", -1)).toBe("sm");
    expect(stepTextSize("sm", -1)).toBe("sm");
  });

  it("offers 90 to 125 percent", () => {
    expect(Object.values(textSizePercent)).toEqual([90, 100, 110, 125]);
  });
});
