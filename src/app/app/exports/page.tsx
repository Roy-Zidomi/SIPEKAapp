import type { Metadata } from "next";

import { ExportForm } from "@/components/exports/export-form";
import { requirePageActor } from "@/lib/auth/actor";
import { activityCategories } from "@/modules/audit/catalog";
import { exportDatasets, exportDatasetsFor } from "@/modules/exports/catalog";
import { currentCampusMonth, maxExportDays } from "@/modules/exports/period";

export const metadata: Metadata = { title: "Ekspor data" };

export default async function ExportsPage() {
  const actor = await requirePageActor(["COORDINATOR", "ADMIN"]);
  const datasets = exportDatasetsFor(actor.role);
  const month = currentCampusMonth();

  return <div className="grid gap-6">
    <div>
      <p className="eyebrow">Laporan</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Ekspor data</h1>
      <p className="mt-3 max-w-3xl leading-7 text-[var(--foreground-muted)]">Unduh data sebagai CSV untuk laporan bulanan atau olahan di spreadsheet. Waktu memakai WIB. Rentang paling lama {maxExportDays} hari, dan setiap ekspor tercatat di log aktivitas.</p>
    </div>
    {datasets.map((dataset) => {
      const meta = exportDatasets[dataset];
      return <section className="panel scroll-mt-6 p-5 sm:p-6" id={dataset} key={dataset}>
        <h2 className="text-xl font-semibold">{meta.label}</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--foreground-muted)]">{meta.description} Rentang tanggal mengikuti {meta.periodBasis}.</p>
        <details className="mb-5 mt-3"><summary className="cursor-pointer text-sm font-semibold text-[var(--accent-strong)]">Kolom yang diekspor ({meta.columns.length})</summary><p className="mt-2 text-sm text-[var(--foreground-muted)]">{meta.columns.join(", ")}</p></details>
        <ExportForm categories={dataset === "activity" ? activityCategories : undefined} dataset={dataset} defaultFrom={month.from} defaultTo={month.to} />
      </section>;
    })}
  </div>;
}
