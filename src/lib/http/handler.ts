import { apiFailure, requestId } from "@/lib/http/response";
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
    return await operation(id);
  } catch (error) {
    console.error("API request failed", { requestId: id, error });
    return apiFailure(error, id);
  }
}
