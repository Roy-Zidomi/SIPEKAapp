import "server-only";

import { z } from "zod";

/** A delivery not sent within this time is dropped: the inbox still holds the notification. */
export const emailStaleAfterHours = 48;

export type SmtpTransportSettings = {
  host: string;
  port: number;
  secure: boolean;
  requireTLS: boolean;
  auth?: { user: string; pass: string };
};

export type EmailSettings =
  | { state: "OFF" }
  | { state: "INVALID"; variables: string[] }
  | { state: "READY"; from: string; transport: SmtpTransportSettings };

export type ReadyEmailSettings = Extract<EmailSettings, { state: "READY" }>;

const blank = (value: unknown) => typeof value === "string" && value.trim() === "" ? undefined : value;
const mailbox = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

/** "no-reply@kampus.ac.id" or "SIPEKA Campus <no-reply@kampus.ac.id>". */
function isSender(value: string) {
  if (/[\r\n]/.test(value)) return false;
  const named = value.match(/^[^<>]*<([^<>]+)>$/);
  return mailbox.test((named ? named[1] : value).trim());
}

const smtpSchema = z.object({
  SMTP_HOST: z.string().trim().min(1).max(253).regex(/^[A-Za-z0-9.:[\]-]+$/),
  SMTP_PORT: z.preprocess(blank, z.coerce.number().int().min(1).max(65_535).optional()),
  SMTP_SECURE: z.preprocess(blank, z.enum(["true", "false"]).optional()),
  SMTP_USER: z.preprocess(blank, z.string().max(320).optional()),
  SMTP_PASSWORD: z.preprocess(blank, z.string().max(1_000).optional()),
  SMTP_FROM: z.string().trim().max(320).refine(isSender),
});

/**
 * Email is off while SMTP_HOST is empty. Once it is set, the rest must be valid
 * or email stays off and only the variable names are reported, so a typo in an
 * optional channel never takes the application down. Port 465 uses implicit
 * TLS; other ports must upgrade with STARTTLS, except on the local machine.
 */
export function emailSettings(env: Record<string, string | undefined> = process.env): EmailSettings {
  if (blank(env.SMTP_HOST) === undefined) return { state: "OFF" };
  const parsed = smtpSchema.safeParse({
    SMTP_HOST: env.SMTP_HOST,
    SMTP_PORT: env.SMTP_PORT,
    SMTP_SECURE: env.SMTP_SECURE,
    SMTP_USER: env.SMTP_USER,
    SMTP_PASSWORD: env.SMTP_PASSWORD,
    SMTP_FROM: env.SMTP_FROM ?? "",
  });
  if (!parsed.success) {
    return { state: "INVALID", variables: [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))].sort() };
  }
  const settings = parsed.data;
  if (Boolean(settings.SMTP_USER) !== Boolean(settings.SMTP_PASSWORD)) {
    return { state: "INVALID", variables: ["SMTP_PASSWORD", "SMTP_USER"] };
  }
  const secure = settings.SMTP_SECURE ? settings.SMTP_SECURE === "true" : settings.SMTP_PORT === 465;
  const port = settings.SMTP_PORT ?? (secure ? 465 : 587);
  const local = /^(localhost|127\.0\.0\.1|\[?::1\]?)$/i.test(settings.SMTP_HOST);
  return {
    state: "READY",
    from: settings.SMTP_FROM,
    transport: {
      host: settings.SMTP_HOST,
      port,
      secure,
      requireTLS: !secure && !local,
      ...(settings.SMTP_USER && settings.SMTP_PASSWORD ? { auth: { user: settings.SMTP_USER, pass: settings.SMTP_PASSWORD } } : {}),
    },
  };
}

export function emailDeliveryAvailable() {
  return emailSettings().state === "READY";
}
