import { Paperclip } from "@phosphor-icons/react/dist/ssr";

import { formatDateTime } from "@/lib/format/datetime";
import { labelOf } from "@/lib/labels";

const purposeLabels: Record<string, string> = {
  REPORT: "Foto laporan",
  WORK_LOG: "Foto pekerjaan",
  RESOLUTION: "Foto hasil",
};

/** The evidence photos of one submitted result, shown inside its card for verification. */
export function ResolutionPhotos({ attachments, resolutionId }: { attachments: ReadonlyArray<Record<string, unknown>>; resolutionId: string }) {
  const photos = attachments.filter((attachment) => String(attachment.resolution_id) === resolutionId);
  if (!photos.length) return null;
  return (
    <ul aria-label="Foto bukti hasil" className="mt-3 grid max-w-sm grid-cols-3 gap-2">
      {photos.map((photo, index) => {
        const href = `/api/v1/attachments/${String(photo.id)}/view`;
        return (
          <li key={String(photo.id)}>
            <a className="group block" href={href} rel="noopener" target="_blank" title="Buka ukuran penuh">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt={`Foto bukti hasil ${index + 1}`}
                className="aspect-square w-full rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-muted)] object-cover transition-opacity group-hover:opacity-90"
                loading="lazy"
                src={href}
              />
            </a>
          </li>
        );
      })}
    </ul>
  );
}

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
