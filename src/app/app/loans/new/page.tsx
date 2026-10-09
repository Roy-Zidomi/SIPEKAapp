import type { Metadata } from "next";
import Link from "next/link";

import { NewLoanForm } from "@/components/loans/new-loan-form";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { listEquipmentTypes } from "@/modules/loans/queries";

export const metadata: Metadata = { title: "Ajukan peminjaman" };

export default async function NewLoanPage() {
  const actor = await requirePageActor(["REPORTER"]);
  const equipmentTypes = await withActorTransaction(actor, (tx) => listEquipmentTypes(tx));
  return <div className="mx-auto max-w-4xl"><Link className="text-sm font-semibold text-[var(--accent-strong)]" href="/app/loans">← Kembali ke peminjaman</Link><p className="eyebrow mt-6">Permintaan baru</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Pinjam alat pembelajaran</h1><p className="mb-6 mt-3 max-w-2xl leading-7 text-[var(--foreground-muted)]">Tentukan jadwal dan jumlah alat. Admin akan memilih unit fisik yang sesuai.</p><NewLoanForm equipmentTypes={equipmentTypes as never} /></div>;
}
