import { describe, expect, it } from "vitest";

import { parseSidebarState } from "@/lib/sidebar";

describe("sidebar", () => {
  it("is collapsed only when the cookie says so", () => {
    expect(parseSidebarState("collapsed")).toBe("collapsed");
    expect(parseSidebarState("expanded")).toBe("expanded");
    expect(parseSidebarState("wide")).toBe("expanded");
    expect(parseSidebarState(undefined)).toBe("expanded");
  });
});
