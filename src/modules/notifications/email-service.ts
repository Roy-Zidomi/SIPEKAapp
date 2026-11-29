import "server-only";

import nodemailer, { type NodemailerError } from "nodemailer";
import type { Sql } from "postgres";

import { serverEnv } from "@/lib/config/env";
import { database } from "@/lib/db/client";
import {
  emailSettings,
  emailStaleAfterHours,
  type EmailSettings,
  type ReadyEmailSettings,
} from "@/modules/notifications/email-settings";
import { renderNotificationEmail } from "@/modules/notifications/email-template";

const maxAttempts = 5;
const claimTimeout = "5 minutes";

export type OutgoingEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers: Record<string, string>;
};

export type SendEmail = (message: OutgoingEmail) => Promise<void>;

export type EmailDispatchResult = {
  configured: boolean;
  processed: number;
  sent: number;
  failed: number;
  skipped: number;
  retry_scheduled: number;
};

type ClaimedEmail = {
  id: string;
  attempts: number;
  title: string;
  action_url: string;
  notification_created_at: Date;
  recipient_email: string;
  recipient_name: string;
  recipient_active: boolean;
  email_enabled: boolean;
};

// Failures that say the server or the credentials cannot be used right now,
// not that this message was refused. They never fail a message for good, and
// the rest of the batch waits for the next run instead of timing out in turn.
const transportFailures = new Set(["ECONNECTION", "ETIMEDOUT", "ESOCKET", "EDNS", "ETLS", "EAUTH", "ENOAUTH", "ECONFIG", "EPROXY"]);

export function emailFailureKind(error: unknown): "TRANSPORT" | "PERMANENT" | "TRANSIENT" {
  if (typeof error !== "object" || error === null) return "TRANSIENT";
  const failure = error as NodemailerError;
  if (failure.code && transportFailures.has(failure.code)) return "TRANSPORT";
  return failure.permanent === true ? "PERMANENT" : "TRANSIENT";
}

/** Minutes before the next try after the given number of attempts: 2, 4, 8, 16, at most 60. */
export function emailRetryDelayMinutes(attempts: number) {
  return Math.min(60, 2 ** attempts);
}

function safeError(error: unknown) {
  const message = error instanceof Error ? error.message : "Unknown email delivery error";
  return message.replace(/[\r\n]+/g, " ").slice(0, 500);
}

let reportedInvalidSettings = "";

function reportInvalidSettings(variables: string[]) {
  const key = variables.join(",");
  if (key === reportedInvalidSettings) return;
  reportedInvalidSettings = key;
  console.error("Email notifications are off: invalid SMTP configuration", { variables });
}

/** One pooled SMTP connection per dispatch, opened on the first message. */
export function smtpSender(settings: ReadyEmailSettings): { send: SendEmail; close: () => void } {
  let transporter: ReturnType<typeof nodemailer.createTransport> | undefined;
  return {
    async send(message) {
      transporter ??= nodemailer.createTransport({
        ...settings.transport,
        pool: true,
        maxConnections: 1,
        maxMessages: 100,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      }, { from: settings.from });
      await transporter.sendMail(message);
    },
    close() {
      transporter?.close();
    },
  };
}

/** Claims abandoned at the last attempt are failed rather than claimed again. */
export async function failExhaustedEmails(sql: Sql): Promise<number> {
  const rows = await sql`
    update app.email_deliveries
    set status = 'FAILED', claimed_at = null, last_error = 'Delivery attempts exhausted'
    where status = 'PROCESSING'
      and attempts >= ${maxAttempts}
      and claimed_at < clock_timestamp() - ${claimTimeout}::interval
  `;
  return rows.count;
}

/**
 * Sends the queued email copies. It runs after every successful mutation and
 * in the daily jobs; without SMTP settings it returns at once and leaves the
 * queue alone. The address, the account state and the preference are read at
 * send time, so a person who opts out or is deactivated gets nothing more.
 */
export async function dispatchPendingEmails(options: {
  limit?: number;
  sql?: Sql;
  send?: SendEmail;
  settings?: EmailSettings;
  origin?: string;
} = {}): Promise<EmailDispatchResult> {
  const settings = options.settings ?? emailSettings();
  const result: EmailDispatchResult = { configured: false, processed: 0, sent: 0, failed: 0, skipped: 0, retry_scheduled: 0 };
  if (settings.state !== "READY") {
    if (settings.state === "INVALID") reportInvalidSettings(settings.variables);
    return result;
  }
  result.configured = true;
  const origin = options.origin ?? serverEnv().APP_ORIGIN;
  const sql = options.sql ?? database();
  const limit = Math.max(1, Math.min(options.limit ?? 25, 100));

  await failExhaustedEmails(sql);
  const claimed = await sql.begin(async (tx) => {
    const rows = await tx<Array<ClaimedEmail>>`
      select delivery.id, delivery.attempts, notification.title, notification.action_url,
        notification.created_at as notification_created_at,
        recipient.email as recipient_email, recipient.display_name as recipient_name,
        recipient.is_active as recipient_active, coalesce(preference.email_enabled, false) as email_enabled
      from app.email_deliveries delivery
      join app.notifications notification on notification.id = delivery.notification_id
      join app.users recipient on recipient.id = notification.recipient_id
      left join app.notification_preferences preference on preference.user_id = recipient.id
      where (delivery.status = 'PENDING' and delivery.available_at <= clock_timestamp())
        or (
          delivery.status = 'PROCESSING'
          and delivery.attempts < ${maxAttempts}
          and delivery.claimed_at < clock_timestamp() - ${claimTimeout}::interval
        )
      order by delivery.created_at
      for update of delivery skip locked
      limit ${limit}
    `;
    if (rows.length) {
      await tx`
        update app.email_deliveries
        set status = 'PROCESSING', claimed_at = clock_timestamp(), attempts = attempts + 1
        where id in ${tx(rows.map((row) => row.id))}
      `;
    }
    return rows;
  }) as ClaimedEmail[];
  result.processed = claimed.length;
  if (!claimed.length) return result;

  const sender = options.send ? { send: options.send, close: () => undefined } : smtpSender(settings);
  const staleBefore = Date.now() - emailStaleAfterHours * 3_600_000;
  let paused: { until: Date; reason: string } | null = null;
  const finish = async (id: string, status: "FAILED" | "SKIPPED", reason: string) => {
    await sql`update app.email_deliveries set status = ${status}, claimed_at = null, last_error = ${reason} where id = ${id}`;
  };

  try {
    for (const item of claimed) {
      if (paused) {
        // Not tried: the claim does not count as an attempt.
        await sql`
          update app.email_deliveries
          set status = 'PENDING', claimed_at = null, attempts = greatest(attempts - 1, 0),
            available_at = ${paused.until}, last_error = ${paused.reason}
          where id = ${item.id}
        `;
        result.retry_scheduled += 1;
        continue;
      }
      if (!item.recipient_active || !item.email_enabled) {
        await finish(item.id, "SKIPPED", "Recipient no longer receives email");
        result.skipped += 1;
        continue;
      }
      if (item.notification_created_at.getTime() < staleBefore) {
        await finish(item.id, "SKIPPED", "Expired before it could be sent");
        result.skipped += 1;
        continue;
      }

      const attempts = item.attempts + 1;
      try {
        const email = renderNotificationEmail({
          recipientName: item.recipient_name,
          recipientEmail: item.recipient_email,
          title: item.title,
          actionUrl: item.action_url,
          origin,
        });
        await sender.send({
          to: item.recipient_email,
          subject: email.subject,
          text: email.text,
          html: email.html,
          headers: {
            "Auto-Submitted": "auto-generated",
            "X-Auto-Response-Suppress": "All",
            "List-Unsubscribe": `<${email.settingsUrl}>`,
          },
        });
        await sql`
          update app.email_deliveries
          set status = 'SENT', sent_at = clock_timestamp(), claimed_at = null, last_error = null
          where id = ${item.id}
        `;
        result.sent += 1;
      } catch (error) {
        const kind = emailFailureKind(error);
        if (kind === "PERMANENT" || attempts >= maxAttempts) {
          await finish(item.id, "FAILED", safeError(error));
          result.failed += 1;
        } else {
          const until = new Date(Date.now() + emailRetryDelayMinutes(attempts) * 60_000);
          await sql`
            update app.email_deliveries
            set status = 'PENDING', claimed_at = null, available_at = ${until}, last_error = ${safeError(error)}
            where id = ${item.id}
          `;
          result.retry_scheduled += 1;
          if (kind === "TRANSPORT") paused = { until, reason: safeError(error) };
        }
      }
    }
  } finally {
    sender.close();
  }
  return result;
}
