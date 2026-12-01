import { NextResponse } from "next/server";

import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { handleApi } from "@/lib/http/handler";
import { attachmentAccess } from "@/modules/attachments/service";

// A stable URL for <img> and "open" links: access is checked on every request
// and the browser is sent to a fresh 60-second signed URL, so links on a page
// never expire while it stays open.
export async function GET(request: Request, context: { params: Promise<{ attachmentId: string }> }) {
  return handleApi(request, async () => {
    const actor = await requireActor(["REPORTER", "COORDINATOR", "TECHNICIAN", "ADMIN"]);
    const { attachmentId } = await context.params;
    const access = await withActorTransaction(actor, (tx) => attachmentAccess(tx, attachmentId));
    const response = NextResponse.redirect(access.signed_url, 302);
    response.headers.set("cache-control", "private, no-store");
    return response;
  });
}
