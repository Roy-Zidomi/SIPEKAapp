import { describe, expect, it } from "vitest";

import { deriveReadinessStatus } from "@/modules/readiness/domain";
import { createReadinessCheckSchema } from "@/modules/readiness/schemas";

describe("room readiness", () => {
  it("menghasilkan status dari tingkat kritis item gagal", () => {
    expect(deriveReadinessStatus([
      { result: "PASS", isCritical: true },
      { result: "PASS", isCritical: false },
    ])).toBe("READY");
    expect(deriveReadinessStatus([
      { result: "PASS", isCritical: true },
      { result: "FAIL", isCritical: false },
    ])).toBe("LIMITED");
    expect(deriveReadinessStatus([
      { result: "FAIL", isCritical: true },
      { result: "PASS", isCritical: false },
    ])).toBe("NOT_READY");
  });

  it("mewajibkan catatan pada item gagal dan menolak item duplikat", () => {
    const itemId = crypto.randomUUID();
    const base = { room_id: crypto.randomUUID(), template_id: crypto.randomUUID() };
    expect(createReadinessCheckSchema.safeParse({
      ...base,
      results: [{ template_item_id: itemId, result: "FAIL" }],
    }).success).toBe(false);
    expect(createReadinessCheckSchema.safeParse({
      ...base,
      results: [
        { template_item_id: itemId, result: "PASS" },
        { template_item_id: itemId, result: "PASS" },
      ],
    }).success).toBe(false);
  });
});
