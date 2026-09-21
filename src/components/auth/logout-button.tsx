"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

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
    const token = readCookie("fixflow_csrf");
    await fetch("/api/v1/auth/logout", {
      method: "POST",
      headers: token ? { "x-csrf-token": decodeURIComponent(token) } : {},
    });
    router.replace("/login");
    router.refresh();
  }

  return (
    <button className="button button-secondary w-full" onClick={logout} disabled={pending} type="button">
      {pending ? "Keluar…" : "Keluar"}
    </button>
  );
}
