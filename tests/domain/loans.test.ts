import { describe, expect, it } from "vitest";

import {
  createEquipmentAssetSchema,
  createLoanSchema,
  loanDecisionSchema,
  returnLoanSchema,
} from "@/modules/loans/schemas";

describe("loan contracts", () => {
  const typeId = crypto.randomUUID();

  it("menerima permintaan valid dan menolak jenis alat duplikat", () => {
    const valid = {
      purpose: "Praktikum pemrograman",
      needed_from: "2026-10-02T09:00:00+07:00",
      due_at: "2026-10-03T09:00:00+07:00",
      items: [{ equipment_type_id: typeId, quantity: 2 }],
    };
    expect(createLoanSchema.safeParse(valid).success).toBe(true);
    expect(createLoanSchema.safeParse({ ...valid, items: [...valid.items, ...valid.items] }).success).toBe(false);
  });

  it("menolak alokasi aset duplikat", () => {
    const assetId = crypto.randomUUID();
    expect(loanDecisionSchema.safeParse({
      decision: "APPROVE",
      expected_version: 1,
      asset_ids: [assetId, assetId],
    }).success).toBe(false);
  });

  it("mewajibkan kondisi setiap aset saat pengembalian", () => {
    expect(returnLoanSchema.safeParse({
      expected_version: 3,
      assets: [{ asset_id: crypto.randomUUID(), condition: "DAMAGED", notes: "Layar retak" }],
    }).success).toBe(true);
    expect(returnLoanSchema.safeParse({
      expected_version: 3,
      assets: [{ asset_id: crypto.randomUUID(), condition: "UNKNOWN" }],
    }).success).toBe(false);
  });

  it("menerima aset baru dengan kondisi yang valid", () => {
    expect(createEquipmentAssetSchema.safeParse({
      equipment_type_id: typeId,
      home_room_id: crypto.randomUUID(),
      asset_code: "LTP-TULT-002",
      name: "Laptop Pembelajaran 02",
      condition: "GOOD",
    }).success).toBe(true);
  });
});
