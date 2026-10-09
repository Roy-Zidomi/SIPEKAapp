import { createServerSupabaseClient } from "@/lib/supabase/server";
import { handleApi } from "@/lib/http/handler";
import { csrfCookieName } from "@/lib/security/csrf";

export async function POST(request: Request) {
  return handleApi(
    request,
    async () => {
      const supabase = await createServerSupabaseClient();
      // Only this device: the default (global) scope also ended the person's sessions on every other device.
      await supabase.auth.signOut({ scope: "local" });
      const response = new Response(null, {
        status: 204,
        headers: { "cache-control": "private, no-store" },
      });
      response.headers.append(
        "set-cookie",
        `${csrfCookieName}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
      );
      return response;
    },
    { csrf: true },
  );
}
