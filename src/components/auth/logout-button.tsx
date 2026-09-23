"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SignOut } from "@phosphor-icons/react";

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
    <button
      className="button button-secondary flex w-full items-center justify-center gap-2 text-sm"
      onClick={logout}
      disabled={pending}
      type="button"
    >
      <SignOut size={16} weight="bold" aria-hidden="true" />
      <span>{pending ? "Keluar…" : "Keluar"}</span>
    </button>
  );
}
