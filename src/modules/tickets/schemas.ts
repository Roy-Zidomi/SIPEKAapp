import { z } from "zod";

import { ticketStatuses } from "@/modules/tickets/domain";

export const createTicketSchema = z.object({
  room_id: z.uuid(),
  facility_id: z.uuid().nullable().optional(),
  title: z.string().trim().min(5).max(160),
  description: z.string().trim().min(10).max(5000),
  urgent_flag: z.boolean().default(false),
  related_ticket_id: z.uuid().nullable().optional(),
  attachment_ids: z.array(z.uuid()).max(3).default([]),
});

export const triageSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("REQUEST_INFORMATION"), question: z.string().trim().min(2).max(3000), expected_version: z.number().int().positive() }),
  z.object({ action: z.literal("TRIAGE"), category_id: z.uuid(), priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]), expected_version: z.number().int().positive() }),
  z.object({ action: z.literal("REJECT"), reason: z.string().trim().min(3).max(2000), expected_version: z.number().int().positive() }),
]);

/** PRD FR-022: the main report is chosen by id or by its number as people quote it. */
export const duplicateSchema = z.object({
  duplicate_of_ticket_id: z.uuid().optional(),
  duplicate_of_ticket_number: z.string().trim().min(3).max(40).optional(),
  reason: z.string().trim().min(3).max(2000),
  expected_version: z.number().int().positive(),
}).refine((value) => Boolean(value.duplicate_of_ticket_id) !== Boolean(value.duplicate_of_ticket_number), {
  path: ["duplicate_of_ticket_number"], message: "Pilih satu laporan utama.",
});

export const assignmentSchema =z.discriminatedUnion("handler_type", [
  z.object({
    handler_type: z.literal("INTERNAL"),
    internal_technician_id: z.uuid(),
    reason: z.string().trim().max(2000).optional(),
    expected_version: z.number().int().positive(),
  }),
  z.object({
    handler_type: z.literal("EXTERNAL"),
    vendor_id: z.uuid(),
    external_technician_id: z.uuid().nullable().optional(),
    reason: z.string().trim().max(2000).optional(),
    expected_version: z.number().int().positive(),
  }),
]);

export const transitionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("START"), expected_version: z.number().int().positive() }),
  z.object({ action: z.literal("WAIT"), reason_code: z.enum(["PART", "ACCESS", "VENDOR_SCHEDULE", "OTHER"]), description: z.string().trim().min(2).max(5000), expected_version: z.number().int().positive() }),
  z.object({ action: z.literal("RESUME"), description: z.string().trim().min(2).max(5000), expected_version: z.number().int().positive() }),
  z.object({ action: z.literal("CANCEL"), reason: z.string().trim().min(3).max(2000), expected_version: z.number().int().positive() }),
]);

export const workLogSchema = z.object({
  event_type: z.enum(["INSPECTION", "PROGRESS", "ACTION"]),
  visibility: z.enum(["PUBLIC", "INTERNAL"]),
  description: z.string().trim().min(2).max(5000),
  occurred_at: z.iso.datetime({ offset: true }),
  attachment_ids: z.array(z.uuid()).max(3).default([]),
}).refine((value) => new Date(value.occurred_at).getTime() <= Date.now() + 5 * 60_000, {
  path: ["occurred_at"], message: "Waktu kejadian tidak boleh berada di masa depan.",
});

export const resolutionSchema = z.object({
  finding: z.string().trim().max(5000).nullable().optional(),
  action_summary: z.string().trim().min(2).max(5000),
  test_result: z.string().trim().min(2).max(5000),
  no_photo_reason: z.string().trim().min(3).max(2000).nullable().optional(),
  occurred_at: z.iso.datetime({ offset: true }),
  attachment_ids: z.array(z.uuid()).max(3).default([]),
  expected_version: z.number().int().positive(),
}).refine((value) => new Date(value.occurred_at).getTime() <= Date.now() + 5 * 60_000, {
  path: ["occurred_at"], message: "Waktu pekerjaan tidak boleh berada di masa depan.",
}).refine((value) => value.attachment_ids.length > 0 || value.no_photo_reason, {
  path: ["no_photo_reason"], message: "Alasan wajib diisi bila tidak ada foto hasil.",
});

export const verificationSchema = z.object({
  decision: z.enum(["ACCEPTED", "RETURNED"]),
  notes: z.string().trim().min(2).max(5000),
  verified_at: z.iso.datetime({ offset: true }),
  expected_version: z.number().int().positive(),
}).refine((value) => new Date(value.verified_at).getTime() <= Date.now() + 5 * 60_000, {
  path: ["verified_at"], message: "Waktu verifikasi tidak boleh berada di masa depan.",
});

export const commentSchema = z.object({
  body: z.string().trim().min(1).max(3000),
  visibility: z.enum(["PUBLIC", "INTERNAL"]),
});

export const informationReplySchema = z.object({
  body: z.string().trim().min(2).max(3000),
  expected_version: z.number().int().positive(),
  attachment_ids: z.array(z.uuid()).max(3).default([]),
});

export const ticketStatusSchema = z.enum(ticketStatuses);
