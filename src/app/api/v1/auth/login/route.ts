import { randomBytes } from "node:crypto";

import { z } from "zod";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/http/api-error";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { csrfCookieName } from "@/lib/security/csrf";
import { enforceRateLimit, requestNetworkScope } from "@/lib/security/rate-limit";
import { currentActor } from "@/lib/auth/actor";

const loginSchema = z.object({
  email: z.email("Format email tidak valid.").max(254).transform((value) => value.trim().toLowerCase()),
  password: z.string().min(1, "Kata sandi wajib diisi.").max(200),
});

export async function POST(request: Request) {
  return handleApi(request, async (id) => {
    await enforceRateLimit(requestNetworkScope(request), "LOGIN", 10, 60 * 15);
    const body = loginSchema.parse(await request.json());
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword(body);
    if (error || !data.user) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Email atau kata sandi tidak cocok.");
    }
    const actor = await currentActor().catch(() => null);
    if (!actor) {
      await supabase.auth.signOut();
      throw new ApiError(403, "ACCOUNT_NOT_READY", "Akun belum aktif atau profil belum siap.");
    }

    const token = randomBytes(32).toString("base64url");
    const response = apiSuccess({ authenticated: true, must_change_password: actor.mustChangePassword }, 200, id);
    response.cookies.set(csrfCookieName, token, {
      httpOnly: false,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 8,
    });
    return response;
  });
}
