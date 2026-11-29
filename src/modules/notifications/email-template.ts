// The email copy of a notification. Like Web Push it carries only the title,
// which names a report number, status or room, and a link: the notification
// body can hold text people wrote, such as a report title or a reason, and
// that stays behind sign-in rather than in mailboxes and provider logs.

export type NotificationEmailInput = {
  recipientName: string | null;
  recipientEmail: string;
  title: string;
  actionUrl: string;
  origin: string;
};

export type NotificationEmail = {
  subject: string;
  text: string;
  html: string;
  settingsUrl: string;
};

const settingsPath = "/app/notifications";

/** An absolute link within the application; anything but a local path falls back to the inbox. */
export function notificationLink(actionUrl: string, origin: string) {
  const path = /^\/(?![/\\])/.test(actionUrl) ? actionUrl : settingsPath;
  return new URL(path, origin).toString();
}

function oneLine(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[character]!);
}

export function renderNotificationEmail(input: NotificationEmailInput): NotificationEmail {
  const title = oneLine(input.title);
  const link = notificationLink(input.actionUrl, input.origin);
  const settingsUrl = notificationLink(settingsPath, input.origin);
  const name = input.recipientName ? oneLine(input.recipientName) : "";
  const greeting = name ? `Halo ${name},` : "Halo,";
  const reason = `Email ini dikirim ke ${input.recipientEmail} karena notifikasi email aktif pada akun SIPEKA Anda.`;

  const text = [
    greeting,
    "",
    title,
    "",
    "Buka SIPEKA Campus untuk melihat detailnya:",
    link,
    "",
    "--",
    `${reason} Untuk berhenti, buka ${settingsUrl} lalu pilih Nonaktifkan email.`,
  ].join("\n");

  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:24px 12px;background:#f4f7f9;font-family:Arial,Helvetica,sans-serif;color:#17212b;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #d8e0e8;border-radius:12px;">
<tr><td style="padding:24px 28px 4px;font-size:14px;font-weight:700;color:#0f766e;">SIPEKA Campus</td></tr>
<tr><td style="padding:12px 28px 0;font-size:15px;line-height:1.6;">${escapeHtml(greeting)}</td></tr>
<tr><td style="padding:8px 28px 0;font-size:18px;line-height:1.4;font-weight:700;">${escapeHtml(title)}</td></tr>
<tr><td style="padding:8px 28px 0;font-size:15px;line-height:1.6;">Buka SIPEKA Campus untuk melihat detailnya.</td></tr>
<tr><td style="padding:20px 28px 8px;"><a href="${escapeHtml(link)}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 20px;border-radius:8px;">Buka di SIPEKA</a></td></tr>
<tr><td style="padding:4px 28px 20px;font-size:13px;line-height:1.6;color:#52606d;word-break:break-all;">Atau salin tautan ini: <a href="${escapeHtml(link)}" style="color:#115e59;">${escapeHtml(link)}</a></td></tr>
<tr><td style="padding:16px 28px 24px;border-top:1px solid #d8e0e8;font-size:12px;line-height:1.6;color:#52606d;">${escapeHtml(reason)} <a href="${escapeHtml(settingsUrl)}" style="color:#115e59;">Matikan notifikasi email</a> kapan saja.</td></tr>
</table>
</body>
</html>`;

  return { subject: `[SIPEKA] ${title}`, text, html, settingsUrl };
}
