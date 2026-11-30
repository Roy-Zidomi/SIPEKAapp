import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { handleApi } from "@/lib/http/handler";
import { apiSuccess } from "@/lib/http/response";
import { pushConfiguration } from "@/modules/notifications/push-service";
import { pushSubscriptionSchema, revokePushSubscriptionSchema } from "@/modules/notifications/push-schemas";

export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor();
    if (!pushConfiguration()) throw new ApiError(503, "PUSH_NOT_CONFIGURED", "Server belum dikonfigurasi untuk mengirim notifikasi push.");
    const input = pushSubscriptionSchema.parse(await request.json());
    const expiresAt = input.expiration_time ? new Date(input.expiration_time) : null;
    const rows = await withActorTransaction(actor, (tx) => tx<Array<{ id: string }>>`
      insert into app.push_subscriptions
        (user_id, endpoint, p256dh, auth_secret, user_agent, expires_at)
      values
        (${actor.id}, ${input.endpoint}, ${input.keys.p256dh}, ${input.keys.auth},
         ${request.headers.get("user-agent")?.slice(0, 500) ?? null}, ${expiresAt})
      on conflict (endpoint) do update
      set p256dh = excluded.p256dh, auth_secret = excluded.auth_secret,
        user_agent = excluded.user_agent, expires_at = excluded.expires_at,
        revoked_at = null, last_used_at = clock_timestamp()
      where push_subscriptions.user_id = ${actor.id}
      returning id
    `);
    if (!rows[0]) throw new ApiError(409, "PUSH_SUBSCRIPTION_CONFLICT", "Notifikasi push di browser ini terhubung ke akun lain. Keluar lalu aktifkan kembali.");
    return apiSuccess(rows[0], 201, requestId);
  }, { csrf: true });
}

export async function DELETE(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor();
    const input = revokePushSubscriptionSchema.parse(await request.json());
    await withActorTransaction(actor, (tx) => tx`
      update app.push_subscriptions set revoked_at = clock_timestamp()
      where user_id = ${actor.id} and endpoint = ${input.endpoint} and revoked_at is null
    `);
    return apiSuccess({ revoked: true }, 200, requestId);
  }, { csrf: true });
}
