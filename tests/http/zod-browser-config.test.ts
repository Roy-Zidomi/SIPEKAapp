// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { z } from "zod";

describe("Zod di browser", () => {
  it("tidak memeriksa new Function, yang dilaporkan CSP ketat sebagai pelanggaran", async () => {
    await import("@/lib/config/env");
    expect(z.core.globalConfig.jitless).toBe(true);
  });
});
