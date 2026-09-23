import { randomBytes } from "node:crypto";

import { currentActor } from "@/lib/auth/actor";
import { ApiError } from "@/lib/http/api-error";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { csrfCookieName } from "@/lib/security/csrf";
import { enforceRateLimit, requestNetworkScope } from "@/lib/security/rate-limit";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { passwordRecoveryOtpSchema } from "@/modules/auth/registration";

export async function POST(request: Request) {
  return handleApi(request, async (id) => {
    await enforceRateLimit(requestNetworkScope(request), "PASSWORD_RECOVERY_VERIFY_NETWORK", 12, 60 * 15);
    const body = passwordRecoveryOtpSchema.parse(await request.json());
    await enforceRateLimit(`password-recovery-verify:${body.email}`, "PASSWORD_RECOVERY_VERIFY_EMAIL", 6, 60 * 15);

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.verifyOtp({
      email: body.email,
      token: body.token,
      type: "recovery",
    });
    if (error || !data.user || !data.session) {
      throw new ApiError(400, "INVALID_RECOVERY_OTP", "OTP tidak valid atau sudah kedaluwarsa.");
    }

    const actor = await currentActor().catch(() => null);
    if (!actor) {
      await supabase.auth.signOut();
      throw new ApiError(403, "ACCOUNT_NOT_AVAILABLE", "Akun tidak aktif atau profil belum siap.");
    }

    const token = randomBytes(32).toString("base64url");
    const response = apiSuccess({ authenticated: true }, 200, id);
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
