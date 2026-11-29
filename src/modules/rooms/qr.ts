import qrcode from "qrcode-generator";

/** The address a room's QR code carries: only the room's id, under the app's origin (PRD CLS-F04). */
export function roomQrUrl(origin: string, roomId: string): string {
  return new URL(`/q/${roomId}`, origin).toString();
}

/** Quiet zone scanners need around the code, in modules. */
const quietZone = 4;

/**
 * The QR modules of `value` as one SVG path, with error correction M (15%) for
 * labels that get scuffed. `size` includes the quiet zone on every side.
 */
export function qrSvgPath(value: string): { size: number; path: string } {
  const qr = qrcode(0, "M");
  qr.addData(value);
  qr.make();
  const count = qr.getModuleCount();
  const parts: string[] = [];
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (qr.isDark(row, col)) parts.push(`M${col + quietZone} ${row + quietZone}h1v1h-1z`);
    }
  }
  return { size: count + quietZone * 2, path: parts.join("") };
}
