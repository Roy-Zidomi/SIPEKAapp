import { z } from "zod";

// Validation messages reach people through field errors, so they are short
// Indonesian sentences about the field rather than Zod's technical defaults.
// Schema-specific messages (refine, superRefine, custom) are left untouched.

function count(value: unknown) {
  return typeof value === "bigint" ? value.toString() : String(value);
}

const formatMessages: Record<string, string> = {
  email: "Alamat email tidak valid.",
  datetime: "Tanggal dan waktu tidak valid.",
  date: "Tanggal tidak valid.",
  uuid: "Pilihan tidak valid.",
  url: "Alamat URL tidak valid.",
};

export const indonesianIssueMessage: z.core.$ZodErrorMap = (issue) => {
  switch (issue.code) {
    case "invalid_type":
      return issue.input === undefined || issue.input === null || issue.input === "" ? "Wajib diisi." : "Format isian tidak sesuai.";
    case "too_small":
      if (issue.origin === "string") return Number(issue.minimum) <= 1 ? "Wajib diisi." : `Minimal ${count(issue.minimum)} karakter.`;
      if (issue.origin === "array" || issue.origin === "set") return `Pilih minimal ${count(issue.minimum)}.`;
      return `Minimal ${count(issue.minimum)}.`;
    case "too_big":
      if (issue.origin === "string") return `Maksimal ${count(issue.maximum)} karakter.`;
      if (issue.origin === "array" || issue.origin === "set") return `Pilih maksimal ${count(issue.maximum)}.`;
      return `Maksimal ${count(issue.maximum)}.`;
    case "invalid_format":
      return formatMessages[issue.format] ?? "Format isian tidak sesuai.";
    case "invalid_value":
      return "Pilihan tidak valid.";
    case "not_multiple_of":
      return "Nilai tidak sesuai kelipatan yang diizinkan.";
    default:
      return undefined;
  }
};

z.config(z.locales.id());
z.config({ customError: indonesianIssueMessage });
