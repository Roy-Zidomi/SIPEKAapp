import { z } from "zod";

export const createBookingSchema = z.object({
  resource_id: z.uuid(),
  purpose: z.string().trim().min(5).max(500),
  participant_count: z.number().int().min(1).max(1000),
  starts_at: z.iso.datetime({ offset: true }),
  ends_at: z.iso.datetime({ offset: true }),
}).refine((value) => new Date(value.ends_at) > new Date(value.starts_at), {
  path: ["ends_at"], message: "Waktu selesai harus setelah waktu mulai.",
});

export const bookingDecisionSchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("APPROVE"), expected_version: z.number().int().positive(), reason: z.string().trim().max(1000).nullable().optional() }),
  z.object({ decision: z.literal("REJECT"), expected_version: z.number().int().positive(), reason: z.string().trim().min(3).max(1000) }),
]);

export const cancelBookingSchema = z.object({
  expected_version: z.number().int().positive(),
  reason: z.string().trim().min(3).max(1000),
});

export const checkInBookingSchema = z.object({ expected_version: z.number().int().positive() });

export const bookingTransitionSchema = z.object({
  action: z.enum(["COMPLETE", "MARK_NO_SHOW"]),
  expected_version: z.number().int().positive(),
  reason: z.string().trim().min(3).max(1000).nullable().optional(),
});

export const createBookableResourceSchema = z.object({
  room_id: z.uuid(),
  code: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(160),
  resource_type: z.enum(["ROOM", "LAB"]),
  description: z.string().trim().max(3000).nullable().optional(),
  capacity: z.number().int().min(1).max(1000),
  min_duration_minutes: z.number().int().min(15).max(1440).default(30),
  max_duration_minutes: z.number().int().min(30).max(10080).default(240),
  lead_time_minutes: z.number().int().min(0).max(43200).default(60),
  feature_ids: z.array(z.uuid()).max(50).default([]),
}).refine((value) => value.max_duration_minutes >= value.min_duration_minutes, {
  path: ["max_duration_minutes"], message: "Durasi maksimum harus lebih besar dari durasi minimum.",
});
