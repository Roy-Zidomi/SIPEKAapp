"use client";

import { Bell } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

import { getApi, mutateApi } from "@/lib/http/client";

type PushState = "CHECKING" | "UNSUPPORTED" | "SERVER_DISABLED" | "INACTIVE" | "ACTIVE" | "DENIED";

function applicationServerKey(value: string) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replaceAll("-", "+").replaceAll("_", "/");
  const raw = atob(base64);
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

async function currentSubscription() {
  const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  return { registration, subscription: await registration.pushManager.getSubscription() };
}

export function PushNotificationControl() {
  const [state, setState] = useState<PushState>("CHECKING");
  const [publicKey, setPublicKey] = useState<string>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        if (active) setState("UNSUPPORTED");
        return;
      }
      try {
        const config = await getApi<{ enabled: boolean; public_key: string | null }>("/api/v1/push/config");
        if (!config.enabled || !config.public_key) {
          if (active) setState("SERVER_DISABLED");
          return;
        }
        if (active) setPublicKey(config.public_key);
        if (Notification.permission === "denied") {
          if (active) setState("DENIED");
          return;
        }
        const { subscription } = await currentSubscription();
        if (active) setState(subscription ? "ACTIVE" : "INACTIVE");
      } catch (caught) {
        if (active) {
          setError(caught instanceof Error ? caught.message : "Status push gagal diperiksa.");
          setState("INACTIVE");
        }
      }
    })();
    return () => { active = false; };
  }, []);

  async function enable() {
    if (!publicKey) return;
    setPending(true); setError(undefined);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "DENIED" : "INACTIVE");
        return;
      }
      const { registration, subscription: existing } = await currentSubscription();
      const subscription = existing ?? await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey(publicKey),
      });
      const serialized = subscription.toJSON();
      if (!serialized.endpoint || !serialized.keys?.p256dh || !serialized.keys.auth) {
        throw new Error("Browser tidak menghasilkan data notifikasi push yang lengkap.");
      }
      await mutateApi("/api/v1/push/subscriptions", {
        endpoint: serialized.endpoint,
        expiration_time: serialized.expirationTime ?? null,
        keys: serialized.keys,
      });
      setState("ACTIVE");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Notifikasi push gagal diaktifkan.");
    } finally { setPending(false); }
  }

  async function disable() {
    setPending(true); setError(undefined);
    try {
      const { subscription } = await currentSubscription();
      if (subscription) {
        await mutateApi("/api/v1/push/subscriptions", { endpoint: subscription.endpoint }, "DELETE");
        await subscription.unsubscribe();
      }
      setState("INACTIVE");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Notifikasi push gagal dinonaktifkan.");
    } finally { setPending(false); }
  }

  const descriptions: Record<PushState, string> = {
    CHECKING: "Memeriksa dukungan browser…",
    UNSUPPORTED: "Browser ini belum mendukung Web Push.",
    SERVER_DISABLED: "Server belum dikonfigurasi untuk mengirim notifikasi push. Notifikasi di aplikasi tetap aktif.",
    INACTIVE: "Aktifkan agar pembaruan penting muncul meski SIPEKA tidak sedang dibuka.",
    ACTIVE: "Notifikasi push aktif pada browser ini.",
    DENIED: "Izin notifikasi diblokir. Ubah izin situs melalui pengaturan browser.",
  };

  return <section className="panel mb-5 flex flex-wrap items-center justify-between gap-4 p-5" aria-live="polite"><div><h2 className="card-title"><Bell aria-hidden="true" className="card-title-icon" size={18} />Notifikasi push</h2><p className="mt-1 text-sm text-[var(--foreground-muted)]">{descriptions[state]}</p>{error ? <p className="mt-2 text-sm text-[var(--danger)]" role="alert">{error}</p> : null}</div>{state === "INACTIVE" ? <button className="button button-primary" disabled={pending} type="button" onClick={enable}>{pending ? "Mengaktifkan…" : "Aktifkan push"}</button> : null}{state === "ACTIVE" ? <button className="button button-secondary" disabled={pending} type="button" onClick={disable}>{pending ? "Memproses…" : "Nonaktifkan"}</button> : null}</section>;
}
