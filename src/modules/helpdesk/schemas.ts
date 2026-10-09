import { z } from "zod";

export const createHelpdeskTicketSchema = z.object({
  category_id: z.uuid(),
  room_id: z.uuid().nullable().optional(),
  title: z.string().trim().min(5).max(160),
  description: z.string().trim().min(10).max(5000),
  urgent_flag: z.boolean().default(false),
  related_ticket_id: z.uuid().nullable().optional(),
  attachment_ids: z.array(z.uuid()).max(3).default([]),
});
