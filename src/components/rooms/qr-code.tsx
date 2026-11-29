import { qrSvgPath } from "@/modules/rooms/qr";

/** A QR code drawn as inline SVG on the server, so it shows and prints without scripts or image requests. */
export function QrCode({ value, label, size = 160 }: { value: string; label: string; size?: number }) {
  const { size: modules, path } = qrSvgPath(value);
  return <svg aria-label={label} height={size} role="img" shapeRendering="crispEdges" viewBox={`0 0 ${modules} ${modules}`} width={size} xmlns="http://www.w3.org/2000/svg">
    <rect fill="#ffffff" height={modules} width={modules} />
    <path d={path} fill="#000000" />
  </svg>;
}
