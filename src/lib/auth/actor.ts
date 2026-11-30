import "server-only";

import type { User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { cache } from "react";

import { ApiError } from "@/lib/http/api-error";
import { withDatabaseRetry } from "@/lib/db/client";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { roles, type Role } from "@/modules/tickets/domain";

export type Actor = {
  id: string;
  displayName: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
};

function isRole(value: string): value is Role {
  return roles.some((role) => role === value);
}

async function profileFor(user: User): Promise<Actor> {
  const rows = await withDatabaseRetry((sql) => sql<
    Array<{
      id: string;
      display_name: string;
      email: string;
      is_active: boolean;
      must_change_password: boolean;
      role: string;
    }>
  >`
    select u.id, u.display_name, u.email, u.is_active, u.must_change_password, r.code as role
    from app.users u
    join app.roles r on r.id = u.role_id
    where u.id = ${user.id}
    limit 1
  `);
  const profile = rows[0];
  if (!profile || !profile.is_active || !isRole(profile.role)) {
    throw new ApiError(403, "ACCOUNT_NOT_READY", "Akun belum aktif atau profil belum siap.");
  }
  return {
    id: profile.id,
    displayName: profile.display_name,
    email: profile.email,
    role: profile.role,
    mustChangePassword: profile.must_change_password,
  };
}

/**
 * The signed-in user's profile, or null. Memoized for one server render, so a
 * layout and its page share a single Supabase Auth check and profile query.
 * Route handlers are not a render pass: there every call checks again.
 */
export const currentActor = cache(async (): Promise<Actor | null> => {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return profileFor(data.user);
});

export async function requireActor(allowed?: readonly Role[], options: { allowPasswordChange?: boolean } = {}): Promise<Actor> {
  const actor = await currentActor();
  if (!actor) throw new ApiError(401, "AUTHENTICATION_REQUIRED", "Silakan masuk kembali.");
  if (actor.mustChangePassword && !options.allowPasswordChange) {
    throw new ApiError(403, "PASSWORD_CHANGE_REQUIRED", "Ganti kata sandi sementara sebelum melanjutkan.");
  }
  if (allowed && !allowed.includes(actor.role)) {
    throw new ApiError(403, "FORBIDDEN", "Anda tidak berwenang melakukan tindakan ini.");
  }
  return actor;
}

export async function requirePageActor(allowed?: readonly Role[], options: { allowPasswordChange?: boolean } = {}): Promise<Actor> {
  const actor = await currentActor().catch(() => null);
  if (!actor) redirect("/login?reason=session");
  if (actor.mustChangePassword && !options.allowPasswordChange) redirect("/change-password");
  if (allowed && !allowed.includes(actor.role)) redirect("/app?reason=forbidden");
  return actor;
}
