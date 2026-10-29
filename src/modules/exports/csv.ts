import { campusDayAndMinutes } from "@/lib/format/datetime";

// CSV meant for spreadsheets: RFC 4180 quoting, CRLF line ends, a UTF-8 byte
// order mark so Excel reads Indonesian text correctly, and text that a
// spreadsheet would run as a formula turned back into plain text.

export const csvDelimiters = { semicolon: ";", comma: "," } as const;
export type CsvDelimiter = keyof typeof csvDelimiters;

export function isCsvDelimiter(value: unknown): value is CsvDelimiter {
  return typeof value === "string" && Object.hasOwn(csvDelimiters, value);
}

/** "2026-10-09 08:30" in campus time: sortable and read as a date by spreadsheets. */
export function csvDateTime(value: Date): string {
  const { day, minutes } = campusDayAndMinutes(value);
  return `${day} ${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

// A report title such as "=HYPERLINK(...)" or "+62 ..." would otherwise run in
// Excel or Sheets when the file is opened (CSV injection).
const formulaStart = /^[=+\-@\t\r]/;

export function csvCell(value: unknown, separator: string): string {
  if (value === null || value === undefined) return "";
  let text: string;
  if (value instanceof Date) text = csvDateTime(value);
  else if (typeof value === "boolean") text = value ? "Ya" : "Tidak";
  else if (typeof value === "number" || typeof value === "bigint") text = String(value);
  else {
    text = String(value);
    if (formulaStart.test(text)) text = `'${text}`;
  }
  return text.includes(separator) || /["\r\n]/.test(text) ? `"${text.replaceAll("\"", "\"\"")}"` : text;
}

export function toCsv(header: readonly string[], rows: readonly (readonly unknown[])[], delimiter: CsvDelimiter = "semicolon"): string {
  const separator = csvDelimiters[delimiter];
  const line = (cells: readonly unknown[]) => cells.map((cell) => csvCell(cell, separator)).join(separator);
  return `\uFEFF${[line(header), ...rows.map(line)].join("\r\n")}\r\n`;
}
