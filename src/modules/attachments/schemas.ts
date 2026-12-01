import { z } from "zod";

export const uploadIntentSchema = z.object({
  purpose: z.enum(["REPORT", "WORK_LOG", "RESOLUTION", "LOAN_RETURN"]),
  mime_type: z.enum(["image/jpeg", "image/png", "image/webp"]),
  size_bytes: z.number().int().min(1).max(2_000_000),
  ticket_id: z.uuid().nullable().optional(),
});
