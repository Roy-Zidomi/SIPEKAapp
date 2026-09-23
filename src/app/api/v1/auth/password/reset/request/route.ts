import { ApiError } from "@/lib/http/api-error";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { enforceRateLimit, requestNetworkScope } from "@/lib/security/rate-limit";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { passwordRecoveryEmailSchema } from "@/modules/auth/registration";

export async function POST(request: Request) {
  return handleApi(request, async (id) => {
    await enforceRateLimit(requestNetworkScope(request), "PASSWORD_RECOVERY_NETWORK", 6, 60 * 60);
    const body = passwordRecoveryEmailSchema.parse(await request.json());
    await enforceRateLimit(`password-recovery:${body.email}`, "PASSWORD_RECOVERY_EMAIL", 3, 60 * 60);

    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.resetPasswordForEmail(body.email);
    if (error?.status === 429) {
      throw new ApiError(429, "RECOVERY_RATE_LIMITED", "Tunggu beberapa saat sebelum meminta OTP baru.");
    }
    if (error && (error.status ?? 500) >= 500) {
      throw new ApiError(502, "RECOVERY_DELIVERY_FAILED", "Email pemulihan belum dapat dikirim. Coba kembali beberapa saat lagi.");
    }

    return apiSuccess(
      { message: "Jika email terdaftar, OTP pemulihan telah dikirim." },
      202,
      id,
    );
  });
}
