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

const confirmed = (message: string) => z.literal(true, { error: message });

/** The requester leaves the room: three confirmations and how they left it. */
export const checkOutBookingSchema = z.object({
  expected_version: z.number().int().positive(),
  room_tidy: confirmed("Pastikan ruang sudah dirapikan."),
  devices_off: confirmed("Pastikan lampu, AC, dan perangkat sudah dimatikan."),
  nothing_left: confirmed("Pastikan tidak ada barang yang tertinggal."),
  notes: z.string().trim().max(1000).nullable().optional().transform((value) => value || null),
});

export const bookingTransitionSchema = z.object({
  action: z.enum(["COMPLETE", "MARK_NO_SHOW"]),
  expected_version: z.number().int().positive(),
  reason: z.string().trim().min(3).max(1000).nullable().optional(),
});

const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Gunakan format jam HH:MM.");

/** The whole policy of one bookable room, replacing the previous one. */
export const bookableResourcePolicySchema = z.object({
  expected_revision: z.string().min(10).max(64),
  name: z.string().trim().min(2).max(160),
  resource_type: z.enum(["ROOM", "LAB"]),
  description: z.string().trim().max(3000).nullable().optional().transform((value) => value || null),
  capacity: z.number().int().min(1).max(1000),
  min_duration_minutes: z.number().int().min(15).max(1440),
  max_duration_minutes: z.number().int().min(30).max(10080),
  lead_time_minutes: z.number().int().min(0).max(43200),
  cancellation_cutoff_minutes: z.number().int().min(0).max(10080),
  check_in_before_minutes: z.number().int().min(0).max(240),
  check_in_after_minutes: z.number().int().min(0).max(240),
  feature_ids: z.array(z.uuid()).max(50),
  // Days left out are closed. Day 0 is Sunday, as in PostgreSQL `extract(dow)`.
  hours: z.array(z.object({
    day_of_week: z.number().int().min(0).max(6),
    opens_at: timeOfDay,
    closes_at: timeOfDay,
  })).min(1, "Buka ruang minimal satu hari dalam seminggu.").max(7),
  reason: z.string().trim().min(3).max(1000),
}).superRefine((value, context) => {
  if (value.max_duration_minutes < value.min_duration_minutes) {
    context.addIssue({ code: "custom", path: ["max_duration_minutes"], message: "Durasi maksimum harus sama atau lebih besar dari durasi minimum." });
  }
  if (new Set(value.feature_ids).size !== value.feature_ids.length) {
    context.addIssue({ code: "custom", path: ["feature_ids"], message: "Fitur tidak boleh duplikat." });
  }
  if (new Set(value.hours.map((day) => day.day_of_week)).size !== value.hours.length) {
    context.addIssue({ code: "custom", path: ["hours"], message: "Setiap hari hanya boleh memiliki satu jam operasional." });
  }
  value.hours.forEach((day, index) => {
    if (day.closes_at <= day.opens_at) {
      context.addIssue({ code: "custom", path: ["hours", index, "closes_at"], message: "Jam tutup harus setelah jam buka." });
    }
  });
});

/** Longest single closure; anything longer is more likely a mistyped year than an intended closure. */
export const maxBlackoutDays = 366;

export const createResourceBlackoutSchema = z.object({
  starts_at: z.iso.datetime({ offset: true }),
  ends_at: z.iso.datetime({ offset: true }),
  // Kept short enough to travel inside the cancellation notice sent to each affected requester.
  reason: z.string().trim().min(3).max(500),
  // Cancel approved bookings and reject waiting requests inside the closure, telling each requester why.
  resolve_conflicts: z.boolean().default(false),
}).superRefine((value, context) => {
  const startsAt = new Date(value.starts_at).getTime();
  const endsAt = new Date(value.ends_at).getTime();
  if (endsAt <= startsAt) {
    context.addIssue({ code: "custom", path: ["ends_at"], message: "Waktu selesai harus setelah waktu mulai." });
  } else if (endsAt - startsAt > maxBlackoutDays * 86_400_000) {
    context.addIssue({ code: "custom", path: ["ends_at"], message: `Penutupan paling lama ${maxBlackoutDays} hari.` });
  }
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
