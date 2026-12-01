import { EnvelopeSimple, Phone, WhatsappLogo } from "@phosphor-icons/react/dist/ssr";

import { telHref, whatsappNumber } from "@/lib/format/phone";

export type VendorContactInfo = { name: string; contact_name: string | null; phone: string | null; email: string | null };

/**
 * How to reach a vendor, shown to coordinators: vendors have no account and get
 * no notification, so the coordinator contacts them directly.
 */
export function VendorContact({ vendor, ticketNumber }: { vendor: VendorContactInfo; ticketNumber: string }) {
  const tel = vendor.phone ? telHref(vendor.phone) : null;
  const whatsapp = vendor.phone ? whatsappNumber(vendor.phone) : null;
  const greeting = `Halo${vendor.contact_name ? ` ${vendor.contact_name}` : ""}, terkait laporan ${ticketNumber} dari SIPEKA Campus.`;
  if (!tel && !vendor.email && !vendor.contact_name) {
    return <p className="mt-1 text-sm text-[var(--foreground-muted)]">Kontak vendor belum diisi Administrator.</p>;
  }
  return (
    <div className="mt-2 grid gap-2">
      {vendor.contact_name ? <p className="text-sm text-[var(--foreground-muted)]">Kontak: <span className="font-medium text-[var(--foreground)]">{vendor.contact_name}</span></p> : null}
      <div className="flex flex-wrap gap-2">
        {tel ? <a className="button button-secondary button-compact gap-1.5" href={tel}><Phone aria-hidden="true" size={16} />{vendor.phone}</a> : null}
        {whatsapp ? (
          <a className="button button-secondary button-compact gap-1.5" href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(greeting)}`} rel="noopener noreferrer" target="_blank">
            <WhatsappLogo aria-hidden="true" size={16} />WhatsApp
          </a>
        ) : null}
        {vendor.email ? (
          <a className="button button-secondary button-compact gap-1.5" href={`mailto:${vendor.email}?subject=${encodeURIComponent(`Laporan ${ticketNumber}`)}`}>
            <EnvelopeSimple aria-hidden="true" size={16} />Email
          </a>
        ) : null}
      </div>
    </div>
  );
}
