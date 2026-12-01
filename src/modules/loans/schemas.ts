import { z } from "zod";

import { assetConditions } from "@/modules/loans/domain";

export const createLoanSchema = z.object({
  purpose: z.string().trim().min(5).max(500),
  needed_from: z.iso.datetime({ offset: true }),
  due_at: z.iso.datetime({ offset: true }),
  items: z.array(z.object({
    equipment_type_id: z.uuid(),
    quantity: z.number().int().min(1).max(50),
  })).min(1).max(20),
}).superRefine((value, context) => {
  if (new Date(value.due_at) <= new Date(value.needed_from)) {
    context.addIssue({ code: "custom", path: ["due_at"], message: "Waktu pengembalian harus setelah waktu mulai." });
  }
  if (new Set(value.items.map((item) => item.equipment_type_id)).size !== value.items.length) {
    context.addIssue({ code: "custom", path: ["items"], message: "Jenis alat tidak boleh duplikat." });
  }
});

export const loanDecisionSchema = z.discriminatedUnion("decision", [
  z.object({
    decision: z.literal("APPROVE"),
    expected_version: z.number().int().positive(),
    asset_ids: z.array(z.uuid()).min(1).max(100),
    reason: z.string().trim().max(1000).nullable().optional(),
  }).refine((value) => new Set(value.asset_ids).size === value.asset_ids.length, {
    path: ["asset_ids"], message: "Aset yang sama tidak boleh dipilih dua kali.",
  }),
  z.object({
    decision: z.literal("REJECT"),
    expected_version: z.number().int().positive(),
    reason: z.string().trim().min(3).max(1000),
  }),
]);

export const cancelLoanSchema = z.object({
  expected_version: z.number().int().positive(),
  reason: z.string().trim().min(3).max(1000),
});

export const checkoutLoanSchema = z.object({ expected_version: z.number().int().positive() });

export const returnLoanSchema = z.object({
  expected_version: z.number().int().positive(),
  assets: z.array(z.object({
    asset_id: z.uuid(),
    condition: z.enum(assetConditions),
    notes: z.string().trim().max(2000).nullable().optional(),
  })).min(1).max(100),
}).refine((value) => new Set(value.assets.map((asset) => asset.asset_id)).size === value.assets.length, {
  path: ["assets"], message: "Aset yang sama tidak boleh dicatat dua kali.",
});

/** The requester's own account that they are done, with photos of the equipment. */
export const reportLoanReturnSchema = z.object({
  notes: z.string().trim().min(3).max(2000),
  attachment_ids: z.array(z.uuid()).min(1, "Lampirkan minimal satu foto alat.").max(3),
});

export const createEquipmentTypeSchema = z.object({
  ticket_category_id: z.uuid(),
  code: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(3000).nullable().optional(),
  max_loan_days: z.number().int().min(1).max(90),
});

const assetChangeReason = z.string().trim().min(3).max(1000);

export const changeEquipmentAssetStatusSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("MARK_AVAILABLE"),
    condition: z.enum(assetConditions).refine((value) => value !== "DAMAGED", { message: "Aset rusak tidak dapat dipinjamkan." }),
    reason: assetChangeReason,
  }),
  z.object({ action: z.literal("SEND_TO_MAINTENANCE"), reason: assetChangeReason }),
  z.object({ action: z.literal("RETIRE"), reason: assetChangeReason }),
]);

export const createEquipmentAssetSchema = z.object({
  equipment_type_id: z.uuid(),
  home_room_id: z.uuid(),
  asset_code: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(160),
  condition: z.enum(assetConditions).default("GOOD"),
});
