import "server-only";

import type { TransactionSql } from "@/lib/db/transaction";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/** Removes objects from one Storage bucket; resolves false when Storage refused. */
export type RemoveStorageObjects = (bucket: string, keys: string[]) => Promise<boolean>;

export type AttachmentCleanupResult = {
  expired: number;
  candidates: number;
  removed: number;
  failed: number;
};

// A validated photo is attached when the form is submitted, normally within
// minutes. One that is still unattached a day later was abandoned.
export const unlinkedAttachmentHours = 24;
const removalGraceMs = 60 * 60 * 1000;

export function storageRemover(): RemoveStorageObjects {
  const supabase = createSupabaseAdminClient();
  return async (bucket, keys) => {
    const { error } = await supabase.storage.from(bucket).remove(keys);
    if (error) console.warn("Attachment storage cleanup failed", { bucket, count: keys.length, error: error.message });
    return !error;
  };
}

/**
 * Expires abandoned uploads, which otherwise count against the storage quota,
 * then deletes the Storage objects of rejected and expired attachments. Rows
 * keep their history; `storage_removed_at` marks the object as gone so later
 * runs move on to newer rows.
 */
export async function cleanupAttachments(
  tx: TransactionSql,
  removeObjects: RemoveStorageObjects,
  { now = new Date(), limit = 200 }: { now?: Date; limit?: number } = {},
): Promise<AttachmentCleanupResult> {
  const unlinkedBefore = new Date(now.getTime() - unlinkedAttachmentHours * 60 * 60 * 1000);
  const expired = await tx`
    update app.attachments
    set status = 'EXPIRED',
      failure_reason = case when status = 'PENDING' then 'Upload intent kedaluwarsa' else 'Tidak pernah dilampirkan' end
    where (status = 'PENDING' and upload_expires_at < ${now})
       or (status = 'VALIDATED' and validated_at < ${unlinkedBefore})
  `;

  type Candidate = { id: string; bucket: string; storage_key: string };
  const candidates = await tx<Array<Candidate>>`
    select id, bucket, storage_key
    from app.attachments
    where storage_removed_at is null
      and status in ('REJECTED', 'EXPIRED')
      and created_at < ${new Date(now.getTime() - removalGraceMs)}
    order by created_at, id
    limit ${limit}
    for update skip locked
  `;
  const byBucket = new Map<string, Candidate[]>();
  for (const candidate of candidates) {
    byBucket.set(candidate.bucket, [...(byBucket.get(candidate.bucket) ?? []), candidate]);
  }

  let removed = 0;
  let failed = 0;
  for (const [bucket, rows] of byBucket) {
    if (await removeObjects(bucket, rows.map((row) => row.storage_key))) {
      await tx`
        update app.attachments set storage_removed_at = clock_timestamp()
        where id in ${tx(rows.map((row) => row.id))}
      `;
      removed += rows.length;
    } else {
      failed += rows.length;
    }
  }
  return { expired: expired.count, candidates: candidates.length, removed, failed };
}
