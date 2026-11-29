import { describe, expect, it } from "vitest";

import { emailPreferenceSchema } from "@/modules/notifications/email-preferences";
import { emailFailureKind, emailRetryDelayMinutes } from "@/modules/notifications/email-service";
import { emailSettings } from "@/modules/notifications/email-settings";
import { notificationLink, renderNotificationEmail } from "@/modules/notifications/email-template";

const from = "SIPEKA Campus <no-reply@kampus.example>";

describe("pengaturan SMTP", () => {
  it("mematikan email selama SMTP_HOST kosong, walau variable lain terisi", () => {
    expect(emailSettings({})).toEqual({ state: "OFF" });
    expect(emailSettings({ SMTP_HOST: "  ", SMTP_PORT: "587", SMTP_FROM: from })).toEqual({ state: "OFF" });
  });

  it("memakai port 587 dengan STARTTLS wajib untuk server di luar mesin lokal", () => {
    expect(emailSettings({ SMTP_HOST: "smtp-relay.example", SMTP_USER: "apikey", SMTP_PASSWORD: "rahasia", SMTP_FROM: from })).toEqual({
      state: "READY",
      from,
      transport: { host: "smtp-relay.example", port: 587, secure: false, requireTLS: true, auth: { user: "apikey", pass: "rahasia" } },
    });
  });

  it("memakai TLS langsung pada port 465 dan mengizinkan server lokal tanpa TLS", () => {
    const implicit = emailSettings({ SMTP_HOST: "smtp.example", SMTP_PORT: "465", SMTP_USER: "u", SMTP_PASSWORD: "p", SMTP_FROM: "no-reply@kampus.example" });
    expect(implicit).toMatchObject({ state: "READY", transport: { port: 465, secure: true, requireTLS: false } });
    expect(emailSettings({ SMTP_HOST: "smtp.example", SMTP_SECURE: "true", SMTP_FROM: from })).toMatchObject({ transport: { port: 465, secure: true } });
    const local = emailSettings({ SMTP_HOST: "127.0.0.1", SMTP_PORT: "1025", SMTP_FROM: from });
    expect(local).toEqual({ state: "READY", from, transport: { host: "127.0.0.1", port: 1025, secure: false, requireTLS: false } });
  });

  it("menyebut nama variable yang salah tanpa nilainya", () => {
    expect(emailSettings({ SMTP_HOST: "smtp.example", SMTP_PORT: "lima", SMTP_FROM: from })).toEqual({ state: "INVALID", variables: ["SMTP_PORT"] });
    expect(emailSettings({ SMTP_HOST: "smtp.example" })).toEqual({ state: "INVALID", variables: ["SMTP_FROM"] });
    expect(emailSettings({ SMTP_HOST: "smtp.example", SMTP_FROM: "SIPEKA <bukan alamat>" })).toEqual({ state: "INVALID", variables: ["SMTP_FROM"] });
    expect(emailSettings({ SMTP_HOST: "smtp.example", SMTP_FROM: "a@b.example\r\nBcc: x@y.example" })).toEqual({ state: "INVALID", variables: ["SMTP_FROM"] });
    expect(emailSettings({ SMTP_HOST: "smtp example", SMTP_FROM: from })).toEqual({ state: "INVALID", variables: ["SMTP_HOST"] });
    expect(emailSettings({ SMTP_HOST: "smtp.example", SMTP_USER: "apikey", SMTP_FROM: from })).toEqual({ state: "INVALID", variables: ["SMTP_PASSWORD", "SMTP_USER"] });
  });
});

describe("isi email notifikasi", () => {
  const base = {
    recipientName: "Rina",
    recipientEmail: "rina@kampus.example",
    title: "Status SIPEKA-2026-000123: Ditriage",
    actionUrl: "/app/tickets/7f6c1c1e-0000-4000-8000-000000000001",
    origin: "https://sipeka.example",
  };

  it("hanya memuat judul dan tautan absolut ke aplikasi", () => {
    const email = renderNotificationEmail(base);
    expect(email.subject).toBe("[SIPEKA] Status SIPEKA-2026-000123: Ditriage");
    expect(email.text).toContain("Halo Rina,");
    expect(email.text).toContain("https://sipeka.example/app/tickets/7f6c1c1e-0000-4000-8000-000000000001");
    expect(email.text).toContain("rina@kampus.example");
    expect(email.settingsUrl).toBe("https://sipeka.example/app/notifications");
    expect(email.html).toContain('href="https://sipeka.example/app/tickets/7f6c1c1e-0000-4000-8000-000000000001"');
    expect(email.html).toContain('href="https://sipeka.example/app/notifications"');
  });

  it("meloloskan HTML dari nama dan judul serta menjaga subjek satu baris", () => {
    const email = renderNotificationEmail({ ...base, recipientName: "<img src=x onerror=alert(1)>", title: "Komentar <b>baru</b>\r\nBcc: x@y" });
    expect(email.subject).toBe("[SIPEKA] Komentar <b>baru</b> Bcc: x@y");
    expect(email.html).not.toContain("<img");
    expect(email.html).not.toContain("<b>baru</b>");
    expect(email.html).toContain("Komentar &lt;b&gt;baru&lt;/b&gt;");
    expect(renderNotificationEmail({ ...base, recipientName: null }).text.startsWith("Halo,\n")).toBe(true);
  });

  it("tidak pernah menautkan keluar dari aplikasi", () => {
    expect(notificationLink("//evil.example/x", base.origin)).toBe("https://sipeka.example/app/notifications");
    expect(notificationLink("/\\evil.example", base.origin)).toBe("https://sipeka.example/app/notifications");
    expect(notificationLink("https://evil.example", base.origin)).toBe("https://sipeka.example/app/notifications");
    expect(notificationLink("javascript:alert(1)", base.origin)).toBe("https://sipeka.example/app/notifications");
    expect(notificationLink("/app/bookings/1?tab=riwayat", base.origin)).toBe("https://sipeka.example/app/bookings/1?tab=riwayat");
  });
});

describe("penanganan kegagalan kirim", () => {
  it("membedakan server tak terjangkau, penolakan permanen, dan gangguan sementara", () => {
    expect(emailFailureKind(Object.assign(new Error("Connection timeout"), { code: "ETIMEDOUT" }))).toBe("TRANSPORT");
    // A rejected login is a configuration problem, not a verdict on the message.
    expect(emailFailureKind(Object.assign(new Error("535 Authentication failed"), { code: "EAUTH", responseCode: 535, permanent: true }))).toBe("TRANSPORT");
    expect(emailFailureKind(Object.assign(new Error("550 Mailbox unavailable"), { code: "EENVELOPE", responseCode: 550, permanent: true }))).toBe("PERMANENT");
    expect(emailFailureKind(Object.assign(new Error("451 Try again later"), { code: "EMESSAGE", responseCode: 451, permanent: false }))).toBe("TRANSIENT");
    expect(emailFailureKind(new Error("Unknown"))).toBe("TRANSIENT");
    expect(emailFailureKind("failure")).toBe("TRANSIENT");
  });

  it("menunda percobaan ulang 2, 4, 8, dan 16 menit, paling lama satu jam", () => {
    expect([1, 2, 3, 4, 6].map(emailRetryDelayMinutes)).toEqual([2, 4, 8, 16, 60]);
  });

  it("menerima pilihan aktif atau nonaktif saja", () => {
    expect(emailPreferenceSchema.parse({ enabled: true })).toEqual({ enabled: true });
    expect(emailPreferenceSchema.safeParse({ enabled: "ya" }).success).toBe(false);
    expect(emailPreferenceSchema.safeParse({}).success).toBe(false);
  });
});
