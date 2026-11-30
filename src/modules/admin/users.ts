import "server-only";

import { randomBytes } from "node:crypto";
import type { z } from "zod";

import type { Actor } from "@/lib/auth/actor";
import { withActorTransaction, type TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { createUserSchema, resetCredentialsSchema, updateUserSchema } from "@/modules/admin/schemas";

const temporaryPassword = () => `${randomBytes(18).toString("base64url")}aA1!`;

async function audit(tx: TransactionSql, actor: Actor, action: string, targetId: string, changes: object, requestId: string) {
  await tx`
    insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id)
    values (${actor.id}, ${action}, 'user', ${targetId}, ${tx.json(changes as never)}, ${requestId})
  `;
}

// Owns its transaction: the Auth account is created first, and any failure,
// including at commit, deletes it so no login exists without a profile.
export async function createManagedUser(
  actor: Actor,
  input: z.infer<typeof createUserSchema>,
  requestId: string,
) {
  const password = temporaryPassword();
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.auth.admin.createUser({
    email: input.email,
    password,
    email_confirm: true,
    user_metadata: { display_name: input.display_name },
  });
  if (error || !data.user) {
    throw new ApiError(error?.status === 422 ? 409 : 502, "AUTH_PROVISIONING_FAILED", "Akun tidak dapat dibuat.");
  }

  const userId = data.user.id;
  try {
    return await withActorTransaction(actor, async (tx) => {
      const rows = await tx<Array<{ id: string; display_name: string; email: string; role: string; is_active: boolean }>>`
        insert into app.users (id, role_id, display_name, email, is_active, must_change_password)
        select ${data.user.id}, role.id, ${input.display_name}, ${input.email}, true, true
        from app.roles role where role.code = ${input.role}
        returning id, display_name, email, ${input.role}::text as role, is_active
      `;
      if (input.role === "TECHNICIAN") {
        const technicians = await tx<Array<{ id: string }>>`
          select id from app.technicians where user_id = ${data.user.id} and type = 'INTERNAL'
        `;
        const technician = technicians[0];
        if (!technician) throw new ApiError(422, "TECHNICIAN_PROFILE_FAILED", "Profil teknisi tidak dapat dibuat.");

        const buildings = await tx<Array<{ building_id: string }>>`
          insert into app.technician_buildings (technician_id, building_id)
          select ${technician.id}, building.id
          from app.buildings building
          where building.id in ${tx(input.building_ids)} and building.is_active
          returning building_id
        `;
        const categories = await tx<Array<{ ticket_category_id: string }>>`
          insert into app.technician_ticket_categories (technician_id, ticket_category_id)
          select ${technician.id}, category.id
          from app.ticket_categories category
          where category.id in ${tx(input.ticket_category_ids)} and category.is_active
          returning ticket_category_id
        `;
        if (buildings.length !== new Set(input.building_ids).size || categories.length !== new Set(input.ticket_category_ids).size) {
          throw new ApiError(422, "INVALID_TECHNICIAN_SCOPE", "Gedung atau bidang teknisi tidak valid.");
        }
      }
      await audit(tx, actor, "USER_CREATED", data.user.id, {
        role: input.role,
        is_active: true,
        building_ids: input.role === "TECHNICIAN" ? input.building_ids : [],
        ticket_category_ids: input.role === "TECHNICIAN" ? input.ticket_category_ids : [],
      }, requestId);
      return { user: rows[0], temporary_password: password };
    });
  } catch (caught) {
    const { error: cleanupError } = await supabase.auth.admin.deleteUser(userId, false);
    if (cleanupError) console.error("Auth user cleanup failed", { userId, error: cleanupError.message });
    throw caught;
  }
}

export async function updateManagedUser(
  tx: TransactionSql,
  actor: Actor,
  targetId: string,
  input: z.infer<typeof updateUserSchema>,
  requestId: string,
) {
  const current = await tx<Array<{ id: string; display_name: string; role: string; is_active: boolean }>>`
    select u.id, u.display_name, role.code as role, u.is_active
    from app.users u join app.roles role on role.id = u.role_id where u.id = ${targetId} for update of u
  `;
  if (!current[0]) throw new ApiError(404, "USER_NOT_FOUND", "Akun tidak ditemukan.");
  // Compare the id the database returned: uuid input ignores case, so the path id may be written differently.
  const self = current[0].id === actor.id;
  if (self && input.role && input.role !== current[0].role) {
    throw new ApiError(403, "SELF_ROLE_CHANGE_FORBIDDEN", "Anda tidak dapat mengubah peran akun sendiri.");
  }
  if (self && input.is_active === false) {
    throw new ApiError(403, "SELF_DEACTIVATION_FORBIDDEN", "Anda tidak dapat menonaktifkan akun sendiri.");
  }
  const role = input.role ?? current[0].role;
  const rows = await tx<Array<{ id: string; display_name: string; email: string; role: string; is_active: boolean }>>`
    update app.users u set
      display_name = ${input.display_name ?? current[0].display_name},
      role_id = role.id,
      is_active = ${input.is_active ?? current[0].is_active}
    from app.roles role
    where u.id = ${targetId} and role.code = ${role}
    returning u.id, u.display_name, u.email, role.code as role, u.is_active
  `;
  await audit(tx, actor, "USER_UPDATED", targetId, {
    before: { display_name: current[0].display_name, role: current[0].role, is_active: current[0].is_active },
    after: { display_name: rows[0].display_name, role: rows[0].role, is_active: rows[0].is_active },
    reason: input.reason,
  }, requestId);
  return rows[0];
}

export async function resetCredentials(
  tx: TransactionSql,
  actor: Actor,
  targetId: string,
  input: z.infer<typeof resetCredentialsSchema>,
  requestId: string,
) {
  const target = await tx<Array<{ id: string }>>`select id from app.users where id = ${targetId} for update`;
  if (!target[0]) throw new ApiError(404, "USER_NOT_FOUND", "Akun tidak ditemukan.");
  // Admins change their own password on the Profile page. The database id is compared,
  // since uuid input ignores case and the path id may be written differently.
  if (target[0].id === actor.id) {
    throw new ApiError(403, "SELF_CREDENTIALS_RESET_FORBIDDEN", "Ganti kata sandi Anda sendiri melalui menu Profil.");
  }
  const password = temporaryPassword();
  // Database writes first: if either fails the transaction rolls back before
  // the password changes, instead of leaving a new password with no audit.
  await tx`update app.users set must_change_password = true where id = ${targetId}`;
  await audit(tx, actor, "USER_CREDENTIALS_RESET", targetId, { reason: input.reason }, requestId);
  const supabase = createSupabaseAdminClient();
  const { error } = await supabase.auth.admin.updateUserById(targetId, { password });
  if (error) throw new ApiError(502, "AUTH_UPDATE_FAILED", "Kata sandi tidak dapat direset.");
  return { user_id: targetId, temporary_password: password };
}
