import { Paperclip } from "@phosphor-icons/react/dist/ssr";

import { formatDateTime } from "@/lib/format/datetime";
import { labelOf } from "@/lib/labels";

const purposeLabels: Record<string, string> = {
  REPORT: "Foto laporan",
  WORK_LOG: "Foto pekerjaan",
  RESOLUTION: "Foto hasil",
};

export function AttachmentGallery({ attachments }: { attachments: ReadonlyArray<Record<string, unknown>> }) {
  if (!attachments.length) return null;
  return (
    <section className="panel p-5 sm:p-6">
      <h2 className="card-title text-lg"><Paperclip aria-hidden="true" className="card-title-icon" size={20} />Foto lampiran</h2>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {attachments.map((attachment, index) => {
          const href = `/api/v1/attachments/${String(attachment.id)}/view`;
          const label = labelOf(purposeLabels, attachment.purpose);
          return (
            <li key={String(attachment.id)}>
              <a className="group block" href={href} rel="noopener" target="_blank" title="Buka ukuran penuh">
                {/* Private, redirect-signed storage URL: next/image would have to proxy it through the optimizer. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  alt={`${label} ${index + 1}`}
                  className="aspect-square w-full rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-muted)] object-cover transition-opacity group-hover:opacity-90"
                  loading="lazy"
                  src={href}
                />
                <span className="mt-1 block text-xs text-[var(--foreground-muted)]">{label} · {formatDateTime(attachment.created_at)}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
