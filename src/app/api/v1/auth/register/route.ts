import { randomBytes } from "node:crypto";

import { currentActor } from "@/lib/auth/actor";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/http/api-error";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { csrfCookieName } from "@/lib/security/csrf";
import { enforceRateLimit, requestNetworkScope } from "@/lib/security/rate-limit";
import { reporterRegistrationSchema, selfServiceRegistrationSource } from "@/modules/auth/registration";

export async function POST(request: Request) {
  return handleApi(request, async (id) => {
    await enforceRateLimit(requestNetworkScope(request), "REGISTER_NETWORK", 8, 60 * 60);
    const body = reporterRegistrationSchema.parse(await request.json());
    await enforceRateLimit(`register:${body.email}`, "REGISTER_EMAIL", 3, 60 * 60);

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.signUp({
      email: body.email,
      password: body.password,
      options: {
        data: {
          display_name: body.display_name,
          registration_source: selfServiceRegistrationSource,
        },
      },
    });

    if (error) {
      if (error.status === 429) {
        throw new ApiError(429, "REGISTRATION_RATE_LIMITED", "Terlalu banyak percobaan pendaftaran. Coba kembali beberapa saat lagi.");
      }
      if (error.code === "user_already_exists") {
        throw new ApiError(409, "EMAIL_ALREADY_REGISTERED", "Email sudah terdaftar. Silakan masuk, atau hubungi Administrator bila lupa kata sandi.");
      }
      throw new ApiError(502, "REGISTRATION_UNAVAILABLE", "Pendaftaran belum dapat diproses. Coba kembali beberapa saat lagi.");
    }

    if (!data.user || !data.session) {
      if (data.user?.identities?.length) {
        await createSupabaseAdminClient().auth.admin.deleteUser(data.user.id, false);
      }
      throw new ApiError(503, "DIRECT_REGISTRATION_DISABLED", "Registrasi langsung belum aktif pada konfigurasi autentikasi server.");
    }

    const actor = await currentActor().catch(() => null);
    if (!actor || actor.role !== "REPORTER") {
      await supabase.auth.signOut();
      await createSupabaseAdminClient().auth.admin.deleteUser(data.user.id, false);
      throw new ApiError(503, "REPORTER_PROFILE_NOT_READY", "Profil pelapor belum siap. Silakan coba kembali.");
    }

    const token = randomBytes(32).toString("base64url");
    const response = apiSuccess({ authenticated: true, role: actor.role }, 201, id);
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
