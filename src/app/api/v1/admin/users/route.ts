import { z } from "zod";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { parsePagination } from "@/lib/http/pagination";
import { apiSuccess } from "@/lib/http/response";
import { createUserSchema } from "@/modules/admin/schemas";
import { createManagedUser } from "@/modules/admin/users";

const roleFilter = z.enum(["REPORTER", "COORDINATOR", "TECHNICIAN", "ADMIN"]);
const statusFilter = z.enum(["active", "inactive"]);

export async function GET(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const url = new URL(request.url);
    const page = parsePagination(url.searchParams);
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
    const role = roleFilter.safeParse(url.searchParams.get("role")).data ?? null;
    const status = statusFilter.safeParse(url.searchParams.get("status")).data ?? null;
    const rows = await withActorTransaction(actor, (tx) => tx`
      select u.id, u.display_name, u.email, role.code as role, u.is_active, u.must_change_password,
        u.created_at, count(*) over()::int as total_count
      from app.users u join app.roles role on role.id = u.role_id
      where (${q} = '' or u.display_name ilike ${`%${q}%`} or u.email ilike ${`%${q}%`})
        and (${role}::text is null or role.code = ${role})
        and (${status}::text is null or u.is_active = (${status} = 'active'))
      order by u.is_active desc, u.display_name, u.email limit ${page.page_size} offset ${page.offset}
    `);
    return apiSuccess({ items: rows, page: page.page, page_size: page.page_size, total: Number(rows[0]?.total_count ?? 0) }, 200, requestId);
  });
}

export async function POST(request: Request) {
  return handleApi(request, async (requestId) => {
    const actor = await requireActor(["ADMIN"]);
    const input = createUserSchema.parse(await request.json());
    const result = await createManagedUser(actor, input, requestId);
    return apiSuccess(result, 201, requestId);
  }, { csrf: true });
}
