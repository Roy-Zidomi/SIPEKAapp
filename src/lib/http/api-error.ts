import { ZodError } from "zod";

import { DomainRuleError } from "@/modules/tickets/domain";

export type FieldErrors = Record<string, string[]>;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fieldErrors?: FieldErrors,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function normalizeError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (error instanceof SyntaxError) {
    return new ApiError(400, "INVALID_JSON", "Isi permintaan harus berupa JSON yang valid.");
  }

  if (error instanceof ZodError) {
    const fields: FieldErrors = {};
    for (const issue of error.issues) {
      const key = issue.path.join(".") || "_form";
      fields[key] ??= [];
      fields[key].push(issue.message);
    }
    return new ApiError(422, "VALIDATION_ERROR", "Periksa kembali data yang dikirim.", fields);
  }

  if (error instanceof DomainRuleError) {
    const status = error.code === "VERSION_CONFLICT" ? 409 : 422;
    return new ApiError(status, error.code, error.message);
  }

  if (typeof error === "object" && error && "code" in error) {
    const code = String(error.code);
    // 40P01: two transactions locked the same rows in opposite order (for example two
    // reports marked as duplicates of each other); the survivor's result stands.
    if (code === "40001" || code === "40P01" || code === "23505" || code === "23P01") {
      return new ApiError(409, "CONFLICT", "Data berubah atau sudah digunakan. Muat ulang lalu coba kembali.");
    }
    if (code === "42501") return new ApiError(403, "FORBIDDEN", "Tindakan ini tidak diizinkan.");
    // Request bodies are validated first, so a malformed value reaching SQL is a path id such as /tickets/abc.
    if (code === "22P02") return new ApiError(404, "NOT_FOUND", "Data tidak ditemukan.");
    if (code === "23503" || code === "23514") {
      return new ApiError(422, "DOMAIN_RULE_VIOLATION", "Data tidak memenuhi aturan proses.");
    }
  }

  // A short technical code (a database code or error name, never the message) lets a
  // person report the failure and the operator match it with the function log.
  const reference = typeof error === "object" && error
    ? String(("code" in error && error.code) || ("name" in error && error.name) || "").replace(/[^\w.-]/g, "").slice(0, 40)
    : "";
  // XX000 comes from the connection pooler, not from user data; its text says what failed.
  const poolerNote = reference === "XX000" && error instanceof Error ? ` ${error.message.replace(/[^\w .:()-]/g, "").slice(0, 100)}` : "";
  return new ApiError(500, "INTERNAL_ERROR", reference ? `Terjadi kesalahan internal (kode ${reference}).${poolerNote}` : "Terjadi kesalahan internal.");
}
