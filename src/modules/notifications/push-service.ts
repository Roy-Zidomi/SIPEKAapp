import "server-only";

import webPush from "web-push";

import { serverEnv } from "@/lib/config/env";
import { database } from "@/lib/db/client";

type PendingDelivery = {
  id: string;
  attempts: number;
  subscription_id: string;
  endpoint: string;
  p256dh: string;
  auth_secret: string;
  notification_id: string;
  title: string;
  action_url: string;
};

export type PushDispatchResult = {
  configured: boolean;
  processed: number;
  delivered: number;
  failed: number;
  retry_scheduled: number;
  subscriptions_revoked: number;
};

export function pushConfiguration() {
  const env = serverEnv();
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) return null;
  return {
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
    subject: env.VAPID_SUBJECT,
  };
}

function errorStatus(error: unknown) {
  return typeof error === "object" && error !== null && "statusCode" in error
    ? Number((error as { statusCode?: unknown }).statusCode)
    : undefined;
}

function safeError(error: unknown) {
  const message = error instanceof Error ? error.message : "Unknown push delivery error";
  return message.replace(/[\r\n]+/g, " ").slice(0, 500);
}

export async function dispatchPendingPushes(limit = 25): Promise<PushDispatchResult> {
  const config = pushConfiguration();
  if (!config) {
    return {
      configured: false,
      processed: 0,
      delivered: 0,
      failed: 0,
      retry_scheduled: 0,
      subscriptions_revoked: 0,
    };
  }
  webPush.setVapidDetails(config.subject, config.publicKey, config.privateKey);
  const sql = database();
  const deliveries = await sql.begin(async (tx) => {
    const rows = await tx<Array<PendingDelivery>>`
      select delivery.id, delivery.attempts, delivery.subscription_id,
        subscription.endpoint, subscription.p256dh, subscription.auth_secret,
        notification.id as notification_id, notification.title, notification.action_url
      from app.push_deliveries delivery
      join app.push_subscriptions subscription on subscription.id = delivery.subscription_id
      join app.notifications notification on notification.id = delivery.notification_id
      where (
          (delivery.status = 'PENDING' and delivery.available_at <= clock_timestamp())
          or (delivery.status = 'PROCESSING' and delivery.claimed_at < clock_timestamp() - interval '5 minutes')
        )
        and subscription.revoked_at is null
        and (subscription.expires_at is null or subscription.expires_at > clock_timestamp())
      order by delivery.created_at
      for update of delivery skip locked
      limit ${Math.max(1, Math.min(limit, 100))}
    `;
    if (rows.length) {
      await tx`
        update app.push_deliveries
        set status = 'PROCESSING', claimed_at = clock_timestamp(), attempts = attempts + 1
        where id in ${tx(rows.map((row) => row.id))}
      `;
    }
    return rows;
  });

  let delivered = 0;
  let failed = 0;
  let retryScheduled = 0;
  let subscriptionsRevoked = 0;
  for (const item of deliveries) {
    try {
      await webPush.sendNotification(
        { endpoint: item.endpoint, keys: { p256dh: item.p256dh, auth: item.auth_secret } },
        JSON.stringify({
          title: item.title,
          body: "Buka SIPEKA Campus untuk melihat detail pembaruan.",
          url: item.action_url,
          tag: `sipeka-${item.notification_id}`,
        }),
        { TTL: 300, urgency: "high" },
      );
      await sql`
        update app.push_deliveries
        set status = 'DELIVERED', delivered_at = clock_timestamp(), claimed_at = null, last_error = null
        where id = ${item.id}
      `;
      await sql`update app.push_subscriptions set last_used_at = clock_timestamp() where id = ${item.subscription_id}`;
      delivered += 1;
    } catch (error) {
      const status = errorStatus(error);
      const attempts = item.attempts + 1;
      if (status === 404 || status === 410) {
        await sql`update app.push_subscriptions set revoked_at = clock_timestamp() where id = ${item.subscription_id}`;
        await sql`
          update app.push_deliveries
          set status = 'FAILED', claimed_at = null, last_error = ${safeError(error)}
          where id = ${item.id}
        `;
        failed += 1;
        subscriptionsRevoked += 1;
      } else if (attempts >= 5) {
        await sql`
          update app.push_deliveries
          set status = 'FAILED', claimed_at = null, last_error = ${safeError(error)}
          where id = ${item.id}
        `;
        failed += 1;
      } else {
        const retryAt = new Date(Date.now() + Math.min(60, 2 ** attempts) * 60_000);
        await sql`
          update app.push_deliveries
          set status = 'PENDING', claimed_at = null, available_at = ${retryAt}, last_error = ${safeError(error)}
          where id = ${item.id}
        `;
        retryScheduled += 1;
      }
    }
  }
  return {
    configured: true,
    processed: deliveries.length,
    delivered,
    failed,
    retry_scheduled: retryScheduled,
    subscriptions_revoked: subscriptionsRevoked,
  };
}
