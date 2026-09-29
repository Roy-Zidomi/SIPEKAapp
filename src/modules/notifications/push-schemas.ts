import { z } from "zod";

const pushEndpoint = z.url().max(4000).refine((value) => value.startsWith("https://"), "Endpoint push harus menggunakan HTTPS.");

export const pushSubscriptionSchema = z.object({
  endpoint: pushEndpoint,
  expiration_time: z.number().int().positive().nullable(),
  keys: z.object({
    p256dh: z.string().min(20).max(500),
    auth: z.string().min(8).max(500),
  }),
});

export const revokePushSubscriptionSchema = z.object({
  endpoint: pushEndpoint,
});
