import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { parsePagination } from "@/lib/http/pagination";
import { apiSuccess } from "@/lib/http/response";
import { createUserSchema } from "@/modules/admin/schemas";
import { createManagedUser } from "@/modules/admin/users";

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const url = new URL(request.url);
    const page = parsePagination(url.searchParams);
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
    const rows = await withActorTransaction(actor, (tx) => tx`
      select u.id, u.display_name, u.email, role.code as role, u.is_active, u.must_change_password,
        u.created_at, count(*) over()::int as total_count
      from app.users u join app.roles role on role.id = u.role_id
      where (${q} = '' or u.display_name ilike ${`%${q}%`} or u.email ilike ${`%${q}%`})
      order by u.display_name limit ${page.page_size} offset ${page.offset}
    `);
    return apiSuccess({ items: rows, page: page.page, page_size: page.page_size, total: Number(rows[0]?.total_count ?? 0) }, 200, requestId);
  });
}

export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const input = createUserSchema.parse(await request.json());
    const result = await withActorTransaction(actor, (tx) => createManagedUser(tx, actor, input, requestId));
    return apiSuccess(result, 201, requestId);
  }, { csrf: true });
}
