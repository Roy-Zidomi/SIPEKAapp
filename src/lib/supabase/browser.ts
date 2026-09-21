"use client";

import { createBrowserClient } from "@supabase/ssr";

import { publicEnv } from "@/lib/config/env";

export function createBrowserSupabaseClient() {
  const env = publicEnv();
  return createBrowserClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}
