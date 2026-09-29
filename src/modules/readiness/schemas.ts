import { z } from "zod";

const resultSchema = z.object({
  template_item_id: z.uuid(),
  result: z.enum(["PASS", "FAIL", "NOT_APPLICABLE"]),
  notes: z.string().trim().min(2).max(3000).nullable().optional(),
});

export const createReadinessCheckSchema = z.object({
  room_id: z.uuid(),
  template_id: z.uuid(),
  summary_notes: z.string().trim().min(2).max(3000).nullable().optional(),
  results: z.array(resultSchema).min(1).max(50),
}).superRefine((value, context) => {
  const ids = value.results.map((item) => item.template_item_id);
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: "custom", path: ["results"], message: "Setiap item checklist hanya boleh diisi sekali." });
  }
  value.results.forEach((item, index) => {
    if (item.result === "FAIL" && !item.notes) {
      context.addIssue({ code: "custom", path: ["results", index, "notes"], message: "Catatan wajib untuk item yang gagal." });
    }
  });
});

export const createReadinessTemplateSchema = z.object({
  code: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(160),
  version: z.number().int().min(1).max(100).default(1),
  valid_for_minutes: z.number().int().min(30).max(10080).default(480),
  room_ids: z.array(z.uuid()).min(1).max(500),
  items: z.array(z.object({
    code: z.string().trim().min(2).max(80),
    label: z.string().trim().min(2).max(160),
    description: z.string().trim().max(3000).nullable().optional(),
    ticket_category_id: z.uuid(),
    is_required: z.boolean().default(true),
    is_critical: z.boolean().default(false),
    sort_order: z.number().int().min(1).max(1000),
  })).min(1).max(50),
}).superRefine((value, context) => {
  if (new Set(value.room_ids).size !== value.room_ids.length) {
    context.addIssue({ code: "custom", path: ["room_ids"], message: "Ruangan tidak boleh duplikat." });
  }
  const itemCodes = value.items.map((item) => item.code.toUpperCase());
  const orders = value.items.map((item) => item.sort_order);
  if (new Set(itemCodes).size !== itemCodes.length) {
    context.addIssue({ code: "custom", path: ["items"], message: "Kode item tidak boleh duplikat." });
  }
  if (new Set(orders).size !== orders.length) {
    context.addIssue({ code: "custom", path: ["items"], message: "Urutan item tidak boleh duplikat." });
  }
});
