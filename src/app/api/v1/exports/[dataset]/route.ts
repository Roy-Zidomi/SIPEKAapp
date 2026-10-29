import { requireActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { handleApi } from "@/lib/http/handler";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { isActivityCategory } from "@/modules/audit/catalog";
import { exportDatasets, isExportDataset } from "@/modules/exports/catalog";
import { isCsvDelimiter, toCsv } from "@/modules/exports/csv";
import { loadExport } from "@/modules/exports/datasets";
import { parseExportPeriod } from "@/modules/exports/period";

export async function GET(request: Request, context: { params: Promise<{ dataset: string }> }) {
  return handleApi(request, async (requestId) => {
    const dataset = (await context.params).dataset;
    if (!isExportDataset(dataset)) throw new ApiError(404, "EXPORT_NOT_FOUND", "Jenis ekspor tidak dikenal.");
    const actor = await requireActor(exportDatasets[dataset].roles);
    await enforceRateLimit(actor.id, "DATA_EXPORT", 30, 60 * 60);
    const params = new URL(request.url).searchParams;
    const period = parseExportPeriod(params);
    const delimiterParam = params.get("delimiter");
    const delimiter = isCsvDelimiter(delimiterParam) ? delimiterParam : "semicolon";
    const categoryParam = params.get("category");
    const category = dataset === "activity" && isActivityCategory(categoryParam) ? categoryParam : undefined;

    const table = await withActorTransaction(actor, async (tx) => {
      const result = await loadExport(tx, dataset, period, { category });
      // Data leaving the system is recorded like any other change.
      await tx`
        insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id)
        values (${actor.id}, 'DATA_EXPORTED', 'export', ${dataset}, ${tx.json({
          dataset, from: period.from, to: period.to, rows: result.rows.length, delimiter, category: category ?? null,
        })}, ${requestId})
      `;
      return result;
    });

    return new Response(toCsv(table.header, table.rows, delimiter), {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="sipeka-${dataset}-${period.from}_${period.to}.csv"`,
        "cache-control": "private, no-store",
        "x-request-id": requestId,
      },
    });
  });
}
