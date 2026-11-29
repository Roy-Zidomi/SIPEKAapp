import { after } from "next/server";

import { apiFailure, requestId } from "@/lib/http/response";
import "@/lib/validation/messages";
import { assertTrustedOrigin } from "@/lib/security/origin";

export async function handleApi(
  request: Request,
  operation: (id: string) => Promise<Response>,
  options: { csrf?: boolean } = {},
): Promise<Response> {
  const id = requestId(request);
  try {
    assertTrustedOrigin(request);
    if (options.csrf) {
      const { assertCsrf } = await import("@/lib/security/csrf");
      assertCsrf(request);
    }
    const response = await operation(id);
    if (response.ok && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      // Sent after the response so a slow push or mail service never delays the user's action.
      after(async () => {
        try {
          const { dispatchPendingPushes } = await import("@/modules/notifications/push-service");
          await dispatchPendingPushes();
        } catch (pushError) {
          console.warn("Push dispatch deferred", { requestId: id, error: pushError });
        }
        try {
          const { dispatchPendingEmails } = await import("@/modules/notifications/email-service");
          await dispatchPendingEmails();
        } catch (emailError) {
          console.warn("Email dispatch deferred", { requestId: id, error: emailError });
        }
      });
    }
    return response;
  } catch (error) {
    console.error("API request failed", { requestId: id, error });
    return apiFailure(error, id);
  }
}
