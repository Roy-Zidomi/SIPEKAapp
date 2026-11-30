"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SignOut } from "@phosphor-icons/react";

import { mutateApi } from "@/lib/http/client";

function readCookie(name: string) {
  return document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

export function LogoutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    if ("serviceWorker" in navigator) {
      try {
        const registration = await navigator.serviceWorker.getRegistration("/");
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription) {
          await mutateApi("/api/v1/push/subscriptions", { endpoint: subscription.endpoint }, "DELETE");
          await subscription.unsubscribe();
        }
      } catch {
        // Logout remains available if browser push cleanup is temporarily unavailable.
      }
    }
    const token = readCookie("fixflow_csrf");
    await fetch("/api/v1/auth/logout", {
      method: "POST",
      headers: token ? { "x-csrf-token": decodeURIComponent(token) } : {},
    });
    router.replace("/login");
    router.refresh();
  }

  return (
    <button
      className="button button-secondary flex w-full items-center justify-center gap-2 text-sm"
      onClick={logout}
      disabled={pending}
      title="Keluar"
      type="button"
    >
      <SignOut size={16} aria-hidden="true" />
      <span className="logout-label">{pending ? "Keluar…" : "Keluar"}</span>
    </button>
  );
}
