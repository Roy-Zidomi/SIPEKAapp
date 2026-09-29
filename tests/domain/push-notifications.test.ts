import { describe, expect, it } from "vitest";

import { pushSubscriptionSchema, revokePushSubscriptionSchema } from "@/modules/notifications/push-schemas";

describe("push subscription contracts", () => {
  const subscription = {
    endpoint: "https://push.example.test/subscriptions/1234567890",
    expiration_time: null,
    keys: {
      p256dh: "A".repeat(65),
      auth: "B".repeat(24),
    },
  };

  it("menerima subscription browser yang lengkap", () => {
    expect(pushSubscriptionSchema.safeParse(subscription).success).toBe(true);
  });

  it("menolak endpoint non-URL dan key kosong", () => {
    expect(pushSubscriptionSchema.safeParse({ ...subscription, endpoint: "javascript:alert(1)", keys: { p256dh: "x", auth: "y" } }).success).toBe(false);
  });

  it("menerima permintaan pencabutan berdasarkan endpoint", () => {
    expect(revokePushSubscriptionSchema.safeParse({ endpoint: subscription.endpoint }).success).toBe(true);
  });
});
